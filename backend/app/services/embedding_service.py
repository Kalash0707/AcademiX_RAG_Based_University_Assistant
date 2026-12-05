"""
Embedding service - handles generating and managing embeddings.
Uses lazy, thread-safe singleton initialization with local-cache-first loading
so backend startup never blocks on HuggingFace Hub network calls.
"""
import asyncio
import logging
import threading
import time
from typing import List, Dict, Any
from app.core.gemini_client import gemini_client
from app.core.chroma_client import chroma_client

from app.core.config import settings

logger = logging.getLogger(__name__)


class EmbeddingService:
    """Service for managing embeddings (lazy singleton model)."""
    
    def __init__(self):
        self.use_remote = settings.ENABLE_REMOTE_EMBEDDINGS
        self.local_model = None
        self._model_lock = threading.Lock()

    def _get_local_model(self):
        """Lazily load SentenceTransformer once, preferring local cache to avoid HF Hub stalls."""
        if self.local_model is not None:
            return self.local_model

        with self._model_lock:
            if self.local_model is not None:
                return self.local_model

            t0 = time.perf_counter()
            model_name = settings.LOCAL_EMBEDDING_MODEL
            logger.info(f"[Embeddings] Loading local model '{model_name}'...")
            try:
                from sentence_transformers import SentenceTransformer
            except ImportError:
                logger.error("sentence-transformers not installed. Fallback failed.")
                raise

            # Try local cache first (avoids 2-3 minute unauthenticated HF Hub network stalls)
            try:
                self.local_model = SentenceTransformer(model_name, local_files_only=True)
                logger.info(f"[Embeddings] Loaded '{model_name}' from local cache in {time.perf_counter() - t0:.2f}s")
            except Exception as cache_err:
                logger.info(f"[Embeddings] Local cache miss ({cache_err}); downloading '{model_name}'...")
                self.local_model = SentenceTransformer(model_name)
                logger.info(f"[Embeddings] Downloaded & loaded '{model_name}' in {time.perf_counter() - t0:.2f}s")

            return self.local_model

    async def warmup(self) -> None:
        """Warm up local embedding model off the event loop (non-blocking background task)."""
        if not self.use_remote and self.local_model is None:
            try:
                await asyncio.to_thread(self._get_local_model)
            except Exception as e:
                logger.warning(f"[Embeddings] Background warmup failed: {e}")

    async def generate_embeddings_for_document(
        self,
        document_id: str,
        chunks: List[str],
        metadata: Dict[str, Any] = None
    ) -> bool:
        """
        Generate embeddings for all chunks and store in ChromaDB
        
        Args:
            document_id: Document identifier
            chunks: List of text chunks
            metadata: Additional metadata
            
        Returns:
            Success status
        """
        if not chunks:
            logger.warning(f"No chunks provided for document {document_id}; skipping embedding generation.")
            return False

        try:
            t0 = time.perf_counter()
            logger.info(f"Generating embeddings for {len(chunks)} chunks")
            
            # Generate embeddings off the event loop
            embeddings = await self.generate_embeddings(chunks)
            
            # Filter out None values
            valid_embeddings = []
            valid_chunks = []
            for chunk, embedding in zip(chunks, embeddings):
                if embedding is not None:
                    valid_chunks.append(chunk)
                    valid_embeddings.append(embedding)
            
            logger.info(f"Generated {len(valid_embeddings)} valid embeddings in {time.perf_counter() - t0:.2f}s")
            
            # Store in ChromaDB off the event loop
            success = await asyncio.to_thread(
                chroma_client.store_embeddings,
                document_id=document_id,
                chunks=valid_chunks,
                embeddings=valid_embeddings,
                metadata=metadata
            )
            
            return success
        except Exception as e:
            logger.error(f"Error generating embeddings: {str(e)}")
            raise
    
    async def generate_embeddings(self, texts: List[str]) -> List[List[float]]:
        """
        Generate embeddings for a list of texts
        
        Args:
            texts: List of strings to embed
            
        Returns:
            List of embedding vectors
        """
        if not texts:
            return []

        try:
            if self.use_remote:
                return await asyncio.to_thread(gemini_client.generate_embeddings_batch, texts)
            else:
                return await asyncio.to_thread(self._encode_local_batch, texts)
        except Exception as e:
            logger.error(f"Error generating batch embeddings: {str(e)}")
            raise

    def _encode_local_batch(self, texts: List[str]) -> List[List[float]]:
        if not texts:
            return []
        model = self._get_local_model()
        return model.encode(
            texts,
            batch_size=32,
            show_progress_bar=False,
        ).tolist()

    async def generate_query_embedding(self, query: str) -> List[float]:
        """
        Generate embedding for a query
        
        Args:
            query: Query text
            
        Returns:
            Embedding vector
        """
        try:
            if self.use_remote:
                return await asyncio.to_thread(gemini_client.generate_embedding, query)
            else:
                return await asyncio.to_thread(self._encode_local_query, query)
        except Exception as e:
            logger.error(f"Error generating query embedding: {str(e)}")
            raise

    def _encode_local_query(self, query: str) -> List[float]:
        model = self._get_local_model()
        return model.encode([query], show_progress_bar=False)[0].tolist()


embedding_service = EmbeddingService()

