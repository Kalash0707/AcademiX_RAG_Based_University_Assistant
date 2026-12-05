"""
AcademiX - AI-Powered Academic Research Intelligence Platform
Main application entry point (Open Access)
"""
import logging
import time
import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.config.database import connect_to_mongo, close_mongo_connection, ensure_indexes
from app.config.redis_config import connect_to_redis, close_redis_connection
from app.utils.logger_config import configure_logging
from app.routers import (
    analysis, auth, chat, documents, keys, search, support
)

# Configure logging
configure_logging()
logger = logging.getLogger(__name__)

# Define lifespan context manager
@asynccontextmanager
async def lifespan(app: FastAPI):
    """Handle startup and shutdown events"""
    startup_t0 = time.perf_counter()
    logger.info("Starting AcademiX application")
    try:
        await connect_to_mongo()
        await ensure_indexes()
        logger.info("Connected to MongoDB and ensured indexes")
    except Exception as e:
        logger.error(f"Failed to connect to MongoDB: {e}")
    
    try:
        await connect_to_redis()
        logger.info("Connected to Redis")
    except Exception as e:
        logger.error(f"Failed to connect to Redis: {e}")
        
    try:
        from app.core.chroma_client import EXPECTED_EMBEDDING_DIM
        backend_name = "Remote (Gemini)" if settings.ENABLE_REMOTE_EMBEDDINGS else f"Local (HuggingFace: {settings.LOCAL_EMBEDDING_MODEL})"
        logger.info(f"Embedding Backend: {backend_name}")
        logger.info(f"Embedding Dimension: {EXPECTED_EMBEDDING_DIM}")
        logger.info(f"Vector Database: ChromaDB at {settings.chroma_persist_dir}")
    except Exception as e:
        logger.error(f"Failed to initialize Vector DB status: {e}")

    # ─── Non-blocking Background Embedding Model Warmup ───
    from app.services.embedding_service import embedding_service
    warmup_task = asyncio.create_task(embedding_service.warmup())

    # ─── Background Cleanup Loop (delayed initial run so startup is instant) ───
    from app.services.cleanup import cleanup_stale_documents
    async def cleanup_loop():
        await asyncio.sleep(30)
        while True:
            try:
                await cleanup_stale_documents(max_age_hours=2)
            except Exception as e:
                logger.error(f"Cleanup loop error: {e}")
            await asyncio.sleep(1800) # Run every 30 minutes

    cleanup_task = asyncio.create_task(cleanup_loop())
    logger.info(f"[Perf] AcademiX ready in {time.perf_counter() - startup_t0:.2f}s")
    
    yield

    cleanup_task.cancel()
    warmup_task.cancel()
    
    # Shutdown
    logger.info("Shutting down AcademiX application")
    try:
        await close_mongo_connection()
        logger.info("Disconnected from MongoDB")
    except Exception as e:
        logger.error(f"Error closing MongoDB: {e}")
    
    try:
        await close_redis_connection()
        logger.info("Disconnected from Redis")
    except Exception as e:
        logger.error(f"Error closing Redis: {e}")


# Create FastAPI app with lifespan
app = FastAPI(
    title="AcademiX API - Open Access",
    description="AI-Powered Academic Research Intelligence Platform",
    version="1.0.0",
    lifespan=lifespan,

)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def timing_middleware(request: Request, call_next):
    """Attach X-Response-Time-Ms header and log timings for API requests."""
    t0 = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    response.headers["X-Response-Time-Ms"] = f"{elapsed_ms:.1f}"
    if request.url.path.startswith("/api/") or request.url.path.startswith("/documents"):
        if elapsed_ms >= 500:
            logger.info(f"[Perf] {request.method} {request.url.path} -> {response.status_code} ({elapsed_ms:.0f}ms)")
    return response

# Include API routers
app.include_router(auth.router, prefix="/api/auth", tags=["Authentication"])
app.include_router(documents.router, prefix="/documents", tags=["Documents"]) # Compatibility alias
app.include_router(documents.router, prefix="/api/documents", tags=["Documents"])
app.include_router(chat.router, prefix="/api/chat", tags=["Chat"])
app.include_router(analysis.router, prefix="/api/analysis", tags=["Analysis"])
app.include_router(keys.router, prefix="/api/keys", tags=["API Keys"])
app.include_router(search.router, prefix="/api/search", tags=["Search"])
app.include_router(support.router, prefix="/api/support", tags=["Support"])


@app.get("/")
async def root():
    """Root endpoint"""
    return {
        "message": "Welcome to AcademiX API",
        "version": "1.0.0",
        "documentation": "/docs"
    }


@app.get("/health")
async def health_check():
    """Health check endpoint"""
    return {
        "status": "healthy",
        "service": "AcademiX API"
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        app,
        host="0.0.0.0",
        port=settings.port,
        log_level="info"
    )
