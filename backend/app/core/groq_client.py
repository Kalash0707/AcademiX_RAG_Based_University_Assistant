"""
Groq API client for conversational responses, analysis, comparison, and reports.
Includes persistent AsyncGroq client reuse and automatic fallback model discovery
if the configured Groq chat model is deprecated or unavailable (HTTP 404).
"""
import asyncio
import logging
import time
from typing import Dict, Any, AsyncIterator, Optional, List
from groq import Groq, AsyncGroq
from app.core.config import settings

logger = logging.getLogger(__name__)

# Preferred chat models in priority order when configured model returns 404/decommissioned
PREFERRED_GROQ_CHAT_MODELS = [
    "llama-3.3-70b-versatile",
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
    "qwen/qwen3.8-27b",
    "qwen/qwen3-32b",
    "llama-3.1-8b-instant",
]

EXCLUDED_MODEL_SUBSTRINGS = (
    "whisper",
    "guard",
    "safeguard",
    "orpheus",
    "tts",
    "embed",
    "moderation",
    "vision-preview",
)


def _is_model_unavailable_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return any(
        token in msg
        for token in ("model_not_found", "model_decommissioned", "does not exist", "decommissioned", "404")
    )


def _is_payload_too_large_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return "413" in msg or "request too large" in msg or "payload too large" in msg


class GroqClient:
    """Client for Groq API operations with reusable async client & auto model resolution."""

    def __init__(self):
        self.api_key = settings.groq_api_key
        self.client = None
        self._async_client: Optional[AsyncGroq] = None
        self.model = settings.groq_chat_model
        self._resolved_model: Optional[str] = None
        self._model_resolve_lock = asyncio.Lock()

        if self.api_key:
            try:
                self.client = Groq(api_key=self.api_key)
            except Exception as e:
                logger.error(f"Failed to initialize Groq Client: {str(e)}")
        else:
            logger.warning("GROQ_API_KEY not found. Groq services will be unavailable.")

    def _ensure_client(self):
        if not self.client:
            raise ValueError("Groq Client not initialized. Check your GROQ_API_KEY.")

    def get_async_client(self) -> AsyncGroq:
        if not self.api_key:
            raise ValueError("Groq Client not initialized. Check your GROQ_API_KEY.")
        if self._async_client is None:
            # max_retries=0 avoids hidden 30-60s Retry-After SDK sleeps so callers can fall back immediately
            self._async_client = AsyncGroq(api_key=self.api_key, timeout=45.0, max_retries=0)
        return self._async_client

    @property
    def active_model(self) -> str:
        return self._resolved_model or self.model

    async def _discover_fallback_model(self, failed_model: str) -> Optional[str]:
        """Query Groq /models once and cache the best available chat model."""
        async with self._model_resolve_lock:
            if self._resolved_model and self._resolved_model != failed_model:
                return self._resolved_model

            t0 = time.perf_counter()
            try:
                client = self.get_async_client()
                models_resp = await client.models.list()
                available_ids = [m.id for m in (models_resp.data or []) if getattr(m, "id", None)]
                chat_candidates = [
                    mid for mid in available_ids
                    if mid != failed_model
                    and not any(ex in mid.lower() for ex in EXCLUDED_MODEL_SUBSTRINGS)
                ]

                chosen = None
                for preferred in PREFERRED_GROQ_CHAT_MODELS:
                    if preferred in chat_candidates:
                        chosen = preferred
                        break
                if not chosen and chat_candidates:
                    chosen = sorted(chat_candidates)[0]

                if chosen:
                    self._resolved_model = chosen
                    self.model = chosen
                    logger.warning(
                        f"[Groq] Configured model '{failed_model}' unavailable. "
                        f"Auto-resolved to '{chosen}' in {time.perf_counter() - t0:.2f}s"
                    )
                    return chosen
            except Exception as e:
                logger.error(f"[Groq] Model discovery failed: {e}")
            return None

    async def chat_completion_async(
        self,
        messages: List[Dict[str, str]],
        temperature: float = 0.3,
        max_tokens: Optional[int] = None,
        response_format: Optional[Dict[str, Any]] = None,
        reasoning_effort: Optional[str] = None,
    ) -> str:
        """Execute an async Groq chat completion with automatic 404 model resolution."""
        client = self.get_async_client()
        model_to_use = self.active_model

        def _build_kwargs(model_name: str, include_reasoning: bool = True) -> Dict[str, Any]:
            kw: Dict[str, Any] = {
                "model": model_name,
                "messages": messages,
                "temperature": temperature,
            }
            if max_tokens is not None:
                kw["max_tokens"] = max_tokens
            if response_format is not None:
                kw["response_format"] = response_format
            # Keep reasoning compact on GPT-OSS reasoning models so output JSON isn't truncated
            if include_reasoning and reasoning_effort and "gpt-oss" in model_name.lower():
                kw["reasoning_effort"] = reasoning_effort
            return kw

        kwargs = _build_kwargs(model_to_use)
        t0 = time.perf_counter()
        try:
            completion = await client.chat.completions.create(**kwargs)
            elapsed = time.perf_counter() - t0
            logger.info(f"[Perf][Groq] chat_completion model={model_to_use} took {elapsed:.2f}s")
            return completion.choices[0].message.content or ""
        except Exception as e:
            if _is_model_unavailable_error(e):
                fallback_model = await self._discover_fallback_model(model_to_use)
                if fallback_model:
                    retry_kwargs = _build_kwargs(fallback_model)
                    t1 = time.perf_counter()
                    try:
                        completion = await client.chat.completions.create(**retry_kwargs)
                    except Exception as inner_err:
                        if _is_payload_too_large_error(inner_err):
                            raise
                        # Retry without optional response_format / reasoning_effort if model rejects them
                        retry_kwargs.pop("response_format", None)
                        retry_kwargs.pop("reasoning_effort", None)
                        completion = await client.chat.completions.create(**retry_kwargs)
                    logger.info(
                        f"[Perf][Groq] chat_completion (resolved={fallback_model}) took {time.perf_counter() - t1:.2f}s"
                    )
                    return completion.choices[0].message.content or ""
            raise

    async def chat_completion_stream_async(
        self,
        messages: List[Dict[str, str]],
        temperature: float = 0.3,
        max_tokens: Optional[int] = None,
    ) -> AsyncIterator[str]:
        """Stream tokens from Groq with automatic 404 model resolution."""
        client = self.get_async_client()
        model_to_use = self.active_model
        kwargs: Dict[str, Any] = {
            "model": model_to_use,
            "messages": messages,
            "temperature": temperature,
            "stream": True,
        }
        if max_tokens is not None:
            kwargs["max_tokens"] = max_tokens

        t0 = time.perf_counter()
        try:
            stream = await client.chat.completions.create(**kwargs)
        except Exception as e:
            if _is_model_unavailable_error(e):
                fallback_model = await self._discover_fallback_model(model_to_use)
                if fallback_model:
                    kwargs["model"] = fallback_model
                    model_to_use = fallback_model
                    stream = await client.chat.completions.create(**kwargs)
                else:
                    raise
            else:
                raise

        first_token_logged = False
        async for chunk in stream:
            delta = chunk.choices[0].delta.content or "" if chunk.choices else ""
            if delta:
                if not first_token_logged:
                    logger.info(f"[Perf][Groq] stream TTFT model={model_to_use} took {time.perf_counter() - t0:.2f}s")
                    first_token_logged = True
                yield delta

    def generate_answer(
        self,
        query: str,
        context: str,
        summary: str = "",
        keywords: list = None
    ) -> Dict[str, Any]:
        """
        Generate answer using Groq API
        
        Args:
            query: User's question
            context: Relevant chunks from ChromaDB
            summary: Document summary
            keywords: Document keywords
            
        Returns:
            Dictionary with answer and metadata
        """
        try:
            self._ensure_client()
            keywords_text = ", ".join(keywords) if keywords else ""
            
            system_prompt = """You are an expert academic AI assistant. You analyze documents and provide 
            accurate, well-researched answers based on the provided context. Always cite the source 
            material and maintain academic rigor. Be concise but thorough."""
            
            user_message = f"""
Based on the following document context, please answer the user's question:

Document Summary:
{summary}

Keywords:
{keywords_text}

Relevant Content:
{context}

User Question:
{query}

Please provide a comprehensive answer based on the document content.
"""
            
            response = self.client.chat.completions.create(
                model=self.model,
                max_tokens=1024,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_message}
                ]
            )
            
            answer = response.choices[0].message.content if response.choices else "No answer generated"
            
            return {
                "answer": answer,
                "model": self.model,
                "tokens_used": response.usage.completion_tokens if hasattr(response, 'usage') else 0
            }
        except Exception as e:
            logger.error(f"Error generating answer with Groq: {str(e)}")
            raise
    
    def generate_chat_response(
        self,
        messages: list,
        system_prompt: str = None
    ) -> str:
        """
        Generate response for multi-turn chat
        
        Args:
            messages: List of message dictionaries with 'role' and 'content'
            system_prompt: Optional system prompt
            
        Returns:
            Generated response text
        """
        try:
            self._ensure_client()
            if system_prompt is None:
                system_prompt = """You are a helpful academic assistant. Provide accurate, 
                insightful responses based on the document context provided."""
            
            # Build messages with system prompt
            all_messages = [{"role": "system", "content": system_prompt}] + messages
            
            response = self.client.chat.completions.create(
                model=self.model,
                max_tokens=1024,
                messages=all_messages
            )
            
            return response.choices[0].message.content if response.choices else "No response generated"
        except Exception as e:
            logger.error(f"Error in chat response: {str(e)}")
            raise


groq_client = GroqClient()
