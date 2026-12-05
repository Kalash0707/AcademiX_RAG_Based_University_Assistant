"""
RAG Chat Pipeline with Multi-LLM Support
"""
import os
import json
import logging
from typing import AsyncIterator
import asyncio

from ..config.settings import settings
from .ml_search import search_pipeline
from ..core.gemini_client import gemini_client
from ..core.groq_client import groq_client

logger = logging.getLogger(__name__)

MAX_CONTEXT_CHARS = 20_000

async def _build_context(
    message: str,
    user_id: str,
    document_ids: list[str] | None,
) -> tuple[list[dict], str]:
    """
    Retrieve relevant chunks, return context parts and formatted text.
    """
    search_results = await search_pipeline(
        query=message,
        limit=7,
        user_id=user_id,
        document_ids=document_ids,
    )

    seen: set[str] = set()
    context_parts: list[dict] = []
    total_chars = 0

    for i, result in enumerate(search_results):
        key = f"{result['documentId']}:{result['chunkIndex']}"
        if key in seen:
            continue
        seen.add(key)

        chunk_text = result.get("fullText", "")
        if total_chars + len(chunk_text) > MAX_CONTEXT_CHARS:
            break

        total_chars += len(chunk_text)
        context_parts.append({
            "index": i + 1,
            "text": chunk_text,
            "documentId": result["documentId"],
            "chunkIndex": result["chunkIndex"],
            "section": result.get("section", "unknown"),
            "score": result.get("relevanceScore", 0),
            "pageNumber": result.get("pageNumber"),
        })

    lines = []
    for p in context_parts:
        page_info = f" | Page: {p['pageNumber']}" if p.get('pageNumber') else ""
        lines.append(f"[Source {p['index']} | Doc: {p['documentId']} | Section: {p['section']}{page_info}]\n{p['text']}")

    context_text = "\n\n---\n\n".join(lines) if lines else "No relevant context found in the indexed documents."

    return context_parts, context_text


LANGUAGE_DIRECTIVES: dict[str, str] = {
    "Spanish": (
        "CRITICAL INSTRUCTION: You MUST respond ENTIRELY in natural academic Spanish (Español). "
        "Every word of your explanation must be in Spanish. Keep [Source N] and [Source N, Page X] citations, "
        "technical terms, and numbers accurate. Even if the retrieved context is in English, your ENTIRE response must be in Spanish."
    ),
    "French": (
        "CRITICAL INSTRUCTION: You MUST respond ENTIRELY in natural academic French (Français). "
        "Every word of your explanation must be in French. Keep [Source N] and [Source N, Page X] citations, "
        "technical terms, and numbers accurate. Even if the retrieved context is in English, your ENTIRE response must be in French."
    ),
    "German": (
        "CRITICAL INSTRUCTION: You MUST respond ENTIRELY in natural academic German (Deutsch). "
        "Every word of your explanation must be in German. Keep [Source N] and [Source N, Page X] citations, "
        "technical terms, and numbers accurate. Even if the retrieved context is in English, your ENTIRE response must be in German."
    ),
    "Hindi": (
        "CRITICAL INSTRUCTION: You MUST write your ENTIRE response in natural, accurate academic Hindi (हिंदी, Devanagari script). "
        "पूरा उत्तर केवल हिंदी (देवनागरी लिपि) में लिखें। "
        "Preserve [Source N] and [Source N, Page X] citations, numbers, and established technical terms accurately. "
        "Even if the retrieved context is in English, translate and synthesize the answer completely in Hindi — do NOT reply in English."
    ),
}

LANGUAGE_ALIASES: dict[str, str] = {
    "hi": "Hindi",
    "hindi": "Hindi",
    "es": "Spanish",
    "spanish": "Spanish",
    "fr": "French",
    "french": "French",
    "de": "German",
    "german": "German",
    "en": "English (US)",
    "en-us": "English (US)",
    "english": "English (US)",
    "english (us)": "English (US)",
}


def normalize_language(language: str | None) -> str:
    if not language:
        return "English (US)"
    cleaned = language.strip()
    if cleaned in LANGUAGE_DIRECTIVES or cleaned == "English (US)":
        return cleaned
    return LANGUAGE_ALIASES.get(cleaned.lower(), cleaned)


def _build_prompt(message: str, context_text: str, language: str = "English (US)") -> str:
    normalized = normalize_language(language)
    lang_directive = LANGUAGE_DIRECTIVES.get(normalized, "")
    lang_block = f"\n\n{lang_directive}\n" if lang_directive else ""
    return f"""You are AcademiX, an expert AI Academic Research Assistant.{lang_block}
Use the retrieved document context below to answer the user's question accurately.
- Cite sources strictly using [Source N] notation when referencing specific content.
- If page numbers are available, include them in citations like [Source N, Page X].
- If the context is missing or insufficient, state that you cannot answer based on the provided documents. Do NOT hallucinate or fabricate information.
- Provide a clear, precise, and well-structured response.

Retrieved Context:
{context_text}

User Question: {message}
"""


async def _generate_groq(prompt: str) -> str:
    return await groq_client.chat_completion_async(
        messages=[{"role": "user", "content": prompt}],
        temperature=0.3,
    )


async def _generate_groq_stream(prompt: str) -> AsyncIterator[str]:
    """Stream tokens from Groq API (with automatic model resolution)."""
    async for delta in groq_client.chat_completion_stream_async(
        messages=[{"role": "user", "content": prompt}],
        temperature=0.3,
    ):
        yield delta


async def chat_pipeline(
    message: str,
    user_id: str = "",
    document_ids: list[str] | None = None,
    language: str = "English (US)",
) -> dict:
    """RAG Chat using Groq with Gemini fallback."""
    context_parts, context_text = await _build_context(message, user_id, document_ids)
    prompt = _build_prompt(message, context_text, language=language)
    provider = settings.LLM_PROVIDER.lower()
    answer = ""

    if provider == "gemini":
        # Gemini first
        try:
            answer = await asyncio.to_thread(
                gemini_client.generate_content,
                model=gemini_client.chat_model_name,
                prompt=prompt
            )
        except Exception as ge:
            logger.warning(f"Gemini failed, falling back to Groq: {ge}")
            try:
                answer = await _generate_groq(prompt)
            except Exception as e:
                logger.error(f"Groq fallback also failed: {e}")
                answer = "Error generating answer. Both LLM providers are unavailable."
    else:
        # Groq first (default)
        try:
            answer = await _generate_groq(prompt)
        except Exception as e:
            logger.warning(f"Groq failed, falling back to Gemini: {e}")
            try:
                answer = await asyncio.to_thread(
                    gemini_client.generate_content,
                    model=gemini_client.chat_model_name,
                    prompt=prompt
                )
            except Exception as ge:
                logger.error(f"Gemini fallback also failed: {ge}")
                answer = "Error generating answer. Both LLM providers are unavailable."

    citations = [
        {
            "index": p["index"],
            "documentId": p["documentId"],
            "chunkIndex": p["chunkIndex"],
            "section": p["section"],
            "relevanceScore": p["score"],
            "pageNumber": p.get("pageNumber"),
        }
        for p in context_parts
    ]

    return {
        "answer": answer,
        "sources": citations,
        "contextChunksUsed": len(context_parts),
        "provider": "Groq/Gemini"
    }


async def chat_stream_pipeline(
    message: str,
    user_id: str = "",
    document_ids: list[str] | None = None,
    language: str = "English (US)",
) -> AsyncIterator[str]:
    """
    True streaming RAG chat with fallback.
    """
    context_parts, context_text = await _build_context(message, user_id, document_ids)
    prompt = _build_prompt(message, context_text, language=language)

    citations = [
        {
            "index": p["index"],
            "documentId": p["documentId"],
            "chunkIndex": p["chunkIndex"],
            "section": p["section"],
            "relevanceScore": p["score"],
            "pageNumber": p.get("pageNumber"),
        }
        for p in context_parts
    ]

    provider = settings.LLM_PROVIDER.lower()

    try:
        if provider == "groq":
            async for token in _generate_groq_stream(prompt):
                yield f"data: {json.dumps({'chunk': token}, ensure_ascii=False)}\n\n"
        else:
            # Fallback for Gemini or other providers (non-streaming for now as per current structure)
            full_text = await asyncio.to_thread(
                gemini_client.generate_content,
                model=gemini_client.chat_model_name,
                prompt=prompt
            )
            yield f"data: {json.dumps({'chunk': full_text}, ensure_ascii=False)}\n\n"
    except Exception as e:
        logger.warning(f"Primary stream failed, falling back: {e}")
        try:
            if provider == "groq":
                # Fallback to non-stream Gemini
                full_text = await asyncio.to_thread(
                    gemini_client.generate_content,
                    model=gemini_client.chat_model_name,
                    prompt=prompt
                )
                yield f"data: {json.dumps({'chunk': full_text}, ensure_ascii=False)}\n\n"
            else:
                # Fallback to non-stream Groq
                full_text = await _generate_groq(prompt)
                yield f"data: {json.dumps({'chunk': full_text}, ensure_ascii=False)}\n\n"
        except Exception as ge:
            yield f"data: {json.dumps({'error': str(ge)}, ensure_ascii=False)}\n\n"

    # Final event with citations
    yield f"data: {json.dumps({'done': True, 'citations': citations}, ensure_ascii=False)}\n\n"
    yield "data: [DONE]\n\n"
