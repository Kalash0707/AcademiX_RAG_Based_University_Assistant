from fastapi import APIRouter, Request, HTTPException, Depends
from fastapi.responses import StreamingResponse
from app.config.database import get_database, find_with_projection
from app.core.dependencies import get_optional_current_user
from app.pipelines.ml_chat import chat_pipeline, chat_stream_pipeline
from typing import Optional, Dict, Any
from datetime import datetime, timezone
import json
import logging

logger = logging.getLogger(__name__)

router = APIRouter()


def get_session_id(request: Request) -> str:
    """Extract session ID from headers; fallback to 'public' if missing."""
    return request.headers.get("X-Session-ID", "public")


@router.get("/history/{document_id}")
async def get_chat_history(
    request: Request, 
    document_id: str,
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_current_user)
):
    session_id = get_session_id(request)
    db = get_database()
    
    # Verify document belongs to current user or guest session
    if current_user:
        doc = await db.documents.find_one({"documentId": document_id, "userId": current_user["id"]})
        if not doc:
            return {"document_id": document_id, "chats": [], "total": 0}
        cursor = db.chat_history.find({
            "document_id": document_id,
            "$or": [{"user_id": current_user["id"]}, {"userId": current_user["id"]}]
        }).sort("timestamp", 1)
    else:
        doc = await db.documents.find_one({
            "documentId": document_id, 
            "$or": [{"sessionId": session_id}, {"sessionId": {"$exists": False}}]
        })
        if not doc:
            return {"document_id": document_id, "chats": [], "total": 0}
        cursor = db.chat_history.find({
            "document_id": document_id,
            "$or": [{"sessionId": session_id}, {"user_id": "public"}, {"userId": "public"}, {"user_id": {"$exists": False}}]
        }).sort("timestamp", 1)

    items = await cursor.to_list(length=500)
    for item in items:
        if "_id" in item:
            item["_id"] = str(item["_id"])

    return {
        "document_id": document_id,
        "chats": items,
        "total": len(items)
    }


@router.post("")
async def chat(
    request: Request, 
    payload: dict,
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_current_user)
):
    """General chat endpoint (non-document-specific)."""
    db = get_database()
    collection_name = payload.get("collection")
    session_id = get_session_id(request)
    
    # Restrict context to current user or current session documents
    if current_user:
        user_id = current_user["id"]
        query_filter = {"userId": user_id}
        if collection_name:
            query_filter["$or"] = [
                {"collection": collection_name},
                {"title": {"$regex": collection_name, "$options": "i"}},
                {"topics": {"$in": [collection_name]}},
                {"analysis.keyInsights": {"$regex": collection_name, "$options": "i"}}
            ]
        target_docs = await find_with_projection(
            db.documents, query_filter, {"documentId": 1, "_id": 0}
        ).to_list(length=1000)
        if collection_name and not target_docs:
            target_docs = await find_with_projection(
                db.documents, {"userId": user_id}, {"documentId": 1, "_id": 0}
            ).to_list(length=1000)
    else:
        user_id = "public"
        query_filter = {"sessionId": session_id}
        if collection_name:
            query_filter["$or"] = [
                {"collection": collection_name},
                {"title": {"$regex": collection_name, "$options": "i"}},
                {"topics": {"$in": [collection_name]}},
                {"analysis.keyInsights": {"$regex": collection_name, "$options": "i"}}
            ]
        target_docs = await find_with_projection(
            db.documents, query_filter, {"documentId": 1, "_id": 0}
        ).to_list(length=1000)
        if collection_name and not target_docs:
            target_docs = await find_with_projection(
                db.documents, {"sessionId": session_id}, {"documentId": 1, "_id": 0}
            ).to_list(length=1000)

    target_doc_ids = [doc["documentId"] for doc in target_docs]
    
    document_ids = payload.get("documentIds") or payload.get("document_ids") or None
    if document_ids:
        document_ids = [did for did in document_ids if did in target_doc_ids]
    else:
        document_ids = target_doc_ids

    query_text = payload.get("query", "")
    language = payload.get("language") or request.headers.get("X-App-Language", "English (US)")
    try:
        result = await chat_pipeline(
            message=query_text,
            user_id=user_id,
            document_ids=document_ids,
            language=language
        )
    except Exception as e:
        return {"error": str(e)}

    answer_content = result.get("answer", "")
    citations = result.get("sources", [])

    # Save to chat_history
    primary_doc_id = document_ids[0] if document_ids and len(document_ids) == 1 else None
    try:
        chat_entry = {
            "document_id": primary_doc_id,
            "document_ids": document_ids,
            "sessionId": session_id if not current_user else None,
            "user_id": user_id,
            "userId": user_id,
            "query": query_text,
            "answer": answer_content,
            "sources": citations,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
        await db.chat_history.insert_one(chat_entry)
    except Exception as err:
        logger.warning(f"Failed to record chat to history: {err}")

    return {
        "message": {
            "content": answer_content,
            "citations": citations,
        },
        "suggestedQuestions": []
    }


@router.post("/query")
async def query_document(
    request: Request, 
    payload: dict,
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_current_user)
):
    session_id = get_session_id(request)
    db = get_database()
    
    document_ids = payload.get("document_ids") or ([payload.get("document_id")] if payload.get("document_id") else None)
    
    # Verify these documents belong to the user or session
    if current_user:
        user_id = current_user["id"]
        if document_ids:
            valid_docs = await find_with_projection(
                db.documents, {"documentId": {"$in": document_ids}, "userId": user_id}, {"documentId": 1, "_id": 0}
            ).to_list(length=100)
            document_ids = [doc["documentId"] for doc in valid_docs]
        else:
            document_ids = []
    else:
        user_id = "public"
        if document_ids:
            valid_docs = await find_with_projection(
                db.documents,
                {
                    "documentId": {"$in": document_ids}, 
                    "$or": [{"sessionId": session_id}, {"sessionId": {"$exists": False}}]
                },
                {"documentId": 1, "_id": 0},
            ).to_list(length=100)
            document_ids = [doc["documentId"] for doc in valid_docs]
        else:
            document_ids = []

    query_text = payload.get("query", "")
    language = payload.get("language") or request.headers.get("X-App-Language", "English (US)")
    try:
        result = await chat_pipeline(
            message=query_text,
            user_id=user_id,
            document_ids=document_ids,
            language=language
        )
    except Exception as e:
        return {"error": str(e)}

    answer_content = result.get("answer", "")
    sources = result.get("sources", [])

    # Save to chat_history
    primary_doc_id = payload.get("document_id") or (document_ids[0] if document_ids and len(document_ids) == 1 else None)
    try:
        chat_entry = {
            "document_id": primary_doc_id,
            "document_ids": document_ids,
            "sessionId": session_id if not current_user else None,
            "user_id": user_id,
            "userId": user_id,
            "query": query_text,
            "answer": answer_content,
            "sources": sources,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
        await db.chat_history.insert_one(chat_entry)
    except Exception as err:
        logger.warning(f"Failed to record query to history: {err}")

    return {
        "answer": answer_content,
        "sources": sources
    }


@router.post("/stream")
async def chat_stream(
    request: Request, 
    payload: dict,
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_current_user)
):
    """
    SSE streaming chat endpoint.
    Streams token-by-token (or chunk-by-chunk) responses.
    """
    session_id = get_session_id(request)
    db = get_database()
    collection_name = payload.get("collection")
    
    # Restrict to current user or session documents
    if current_user:
        user_id = current_user["id"]
        query_filter = {"userId": user_id}
        if collection_name:
            query_filter["$or"] = [
                {"collection": collection_name},
                {"title": {"$regex": collection_name, "$options": "i"}},
                {"topics": {"$in": [collection_name]}},
                {"analysis.keyInsights": {"$regex": collection_name, "$options": "i"}}
            ]
        target_docs = await find_with_projection(
            db.documents, query_filter, {"documentId": 1, "_id": 0}
        ).to_list(length=1000)
        if collection_name and not target_docs:
            target_docs = await find_with_projection(
                db.documents, {"userId": user_id}, {"documentId": 1, "_id": 0}
            ).to_list(length=1000)
    else:
        user_id = "public"
        query_filter = {"sessionId": session_id}
        if collection_name:
            query_filter["$or"] = [
                {"collection": collection_name},
                {"title": {"$regex": collection_name, "$options": "i"}},
                {"topics": {"$in": [collection_name]}},
                {"analysis.keyInsights": {"$regex": collection_name, "$options": "i"}}
            ]
        target_docs = await find_with_projection(
            db.documents, query_filter, {"documentId": 1, "_id": 0}
        ).to_list(length=1000)
        if collection_name and not target_docs:
            target_docs = await find_with_projection(
                db.documents, {"sessionId": session_id}, {"documentId": 1, "_id": 0}
            ).to_list(length=1000)

    target_doc_ids = [doc["documentId"] for doc in target_docs]
    
    document_ids = payload.get("documentIds") or payload.get("document_ids") or None
    if document_ids:
        document_ids = [did for did in document_ids if did in target_doc_ids]
    else:
        document_ids = target_doc_ids

    query_text = payload.get("query", "")
    language = payload.get("language") or request.headers.get("X-App-Language", "English (US)")

    async def event_generator():
        collected_chunks = []
        final_citations = []
        try:
            async for chunk in chat_stream_pipeline(
                message=query_text,
                user_id=user_id,
                document_ids=document_ids,
                language=language
            ):
                try:
                    if chunk.startswith("data: "):
                        data_part = chunk[6:].strip()
                        if data_part and data_part != "[DONE]":
                            parsed = json.loads(data_part)
                            if "chunk" in parsed:
                                collected_chunks.append(parsed["chunk"])
                            if "citations" in parsed:
                                final_citations.extend(parsed["citations"])
                except Exception:
                    pass
                yield chunk
        except Exception as e:
            yield f"data: {json.dumps({'error': str(e)})}\n\n"
            yield "data: [DONE]\n\n"

        # Save complete interaction to chat_history
        try:
            full_answer = "".join(collected_chunks)
            primary_doc_id = document_ids[0] if document_ids and len(document_ids) == 1 else None
            chat_entry = {
                "document_id": primary_doc_id,
                "document_ids": document_ids,
                "sessionId": session_id if not current_user else None,
                "user_id": user_id,
                "userId": user_id,
                "query": query_text,
                "answer": full_answer,
                "sources": final_citations,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
            await db.chat_history.insert_one(chat_entry)
        except Exception as err:
            logger.warning(f"Failed to record streamed chat to history: {err}")

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "Content-Type": "text/event-stream",
            "X-Accel-Buffering": "no",
        },
    )


@router.delete("/history/{id}")
async def clear_chat_history(
    request: Request, 
    id: str,
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_current_user)
):
    """
    Clear chat history for a document ID OR a session ID.
    """
    session_id = get_session_id(request)
    db = get_database()
    
    if current_user:
        user_id = current_user["id"]
        filter_query = {
            "$and": [
                {"$or": [{"document_id": id}, {"sessionId": id}, {"document_ids": id}]},
                {"$or": [{"user_id": user_id}, {"userId": user_id}]}
            ]
        }
    else:
        filter_query = {
            "$and": [
                {"$or": [{"document_id": id}, {"sessionId": id}, {"document_ids": id}]},
                {"$or": [{"sessionId": session_id}, {"user_id": "public"}, {"userId": "public"}, {"user_id": {"$exists": False}}]}
            ]
        }
    
    doc_result = await db.chat_history.delete_many(filter_query)
    await db.chats.delete_many(filter_query)
    
    return {
        "message": "Chat history cleared",
        "deleted_count": doc_result.deleted_count
    }
