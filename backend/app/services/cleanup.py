import logging
import os
import time
from datetime import datetime, timedelta, timezone
from ..config.database import get_database, find_with_projection

logger = logging.getLogger(__name__)

async def cleanup_stale_documents(max_age_hours: int = 2):
    """
    Delete guest documents that are older than max_age_hours.
    This serves as a safety net if session cleanup fails.
    CRITICAL: Only guest/public documents are eligible for cleanup.
    Documents belonging to authenticated users (userId != "public") are NEVER deleted.
    """
    db = get_database()
    cutoff_time = datetime.now(timezone.utc) - timedelta(hours=max_age_hours)
    
    # We use uploadDate to determine age.
    # CRITICAL: ONLY select guest documents (where userId is 'public' or does not exist).
    # Authenticated user documents MUST NEVER be included in cleanup!
    query = {
        "uploadDate": {"$lt": cutoff_time.isoformat()},
        "sessionId": {"$ne": "public"},
        "$or": [
            {"userId": "public"},
            {"userId": {"$exists": False}}
        ]
    }
    
    docs = await find_with_projection(
        db.documents, query, {"documentId": 1, "sessionId": 1, "_id": 0}
    ).to_list(length=1000)
    if not docs:
        return
        
    logger.info(f"Found {len(docs)} stale guest documents for cleanup.")
    
    UPLOAD_DIR = os.path.join(os.getcwd(), "uploads")
    
    for doc in docs:
        doc_id = doc["documentId"]
        
        # 1. Delete File (.pdf or .docx)
        for ext in (".pdf", ".docx"):
            file_path = os.path.join(UPLOAD_DIR, f"{doc_id}{ext}")
            if os.path.exists(file_path):
                try:
                    os.remove(file_path)
                except Exception as e:
                    logger.error(f"Failed to delete file {file_path}: {e}")
                
        # 2. Delete Vector Chunks
        try:
            from ..services.chroma_db import delete_document_chunks
            await delete_document_chunks(doc_id)
        except Exception:
            pass
            
        # 3. Delete Chat History for this guest document
        try:
            await db.chat_history.delete_many({
                "document_id": doc_id,
                "$or": [{"user_id": "public"}, {"userId": "public"}, {"user_id": {"$exists": False}}]
            })
            await db.chats.delete_many({
                "document_id": doc_id,
                "$or": [{"user_id": "public"}, {"userId": "public"}, {"user_id": {"$exists": False}}]
            })
        except Exception:
            pass
            
    # 4. Delete from DB (Documents) matching the guest query
    await db.documents.delete_many(query)
    
    # 5. Catch any chats directly by sessionId for the stale guest documents
    for doc in docs:
        sid = doc.get("sessionId")
        if sid and sid != "public":
            await db.chat_history.delete_many({
                "sessionId": sid,
                "$or": [{"user_id": "public"}, {"userId": "public"}, {"user_id": {"$exists": False}}]
            })
            await db.chats.delete_many({
                "sessionId": sid,
                "$or": [{"user_id": "public"}, {"userId": "public"}, {"user_id": {"$exists": False}}]
            })

    logger.info(f"Successfully cleaned up {len(docs)} stale guest documents and associated history.")
