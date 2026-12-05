from fastapi import APIRouter, Request, HTTPException, Depends
from typing import Dict, Any, Optional
import time
import logging
from ..config.database import get_database, find_with_projection
from ..core.dependencies import get_optional_current_user
from ..pipelines.ml_search import search_pipeline

logger = logging.getLogger(__name__)
router = APIRouter()


@router.post("")
@router.post("/")
async def search_documents(
    request: Request, 
    body: Dict[str, Any],
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_current_user)
):
    query = (body.get("query") or "").strip()
    if not query:
        return []

    page = int(body.get("page", 1))
    limit = int(body.get("limit", 10))
    document_ids = body.get("document_ids") or body.get("documentIds") or None

    db = get_database()
    collection_name = body.get("collection")
    
    # Restrict search strictly to documents belonging to current authenticated user (or session for guest)
    t0 = time.perf_counter()
    id_proj = {"documentId": 1, "_id": 0}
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
        target_docs = await find_with_projection(db.documents, query_filter, id_proj).to_list(length=1000)
        if collection_name and not target_docs:
            target_docs = await find_with_projection(db.documents, {"userId": user_id}, id_proj).to_list(length=1000)
    else:
        session_id = request.headers.get("X-Session-ID", "public")
        user_id = "public"
        query_filter = {"sessionId": session_id}
        if collection_name:
            query_filter["$or"] = [
                {"collection": collection_name},
                {"title": {"$regex": collection_name, "$options": "i"}},
                {"topics": {"$in": [collection_name]}},
                {"analysis.keyInsights": {"$regex": collection_name, "$options": "i"}}
            ]
        target_docs = await find_with_projection(db.documents, query_filter, id_proj).to_list(length=1000)
        if collection_name and not target_docs:
            target_docs = await find_with_projection(db.documents, {"sessionId": session_id}, id_proj).to_list(length=1000)

    target_doc_ids = [doc["documentId"] for doc in target_docs]
    if not target_doc_ids:
        return []

    if document_ids:
        # Narrow down search to requested IDs that also belong to this filtered list
        document_ids = [did for did in document_ids if did in target_doc_ids]
        if not document_ids:
            return []
    else:
        # Search across all documents in the current user/session library
        document_ids = target_doc_ids

    try:
        # Use semantic search pipeline scoped to this user's documents
        results = await search_pipeline(
            query=query,
            limit=limit * 3,  # Fetch extra for deduplication
            user_id=user_id,
            document_ids=document_ids
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Semantic search failed: {str(e)}")

    # Fetch lightweight document metadata from MongoDB for enriched results (exclude full content)
    doc_ids = list(set(r.get("documentId") for r in results if r.get("documentId")))
    docs_meta = {}
    meta_proj = {"documentId": 1, "title": 1, "authors": 1, "year": 1, "metadata": 1, "_id": 0}
    if doc_ids:
        if current_user:
            cursor = find_with_projection(
                db.documents, {"documentId": {"$in": doc_ids}, "userId": current_user["id"]}, meta_proj
            )
        else:
            session_id = request.headers.get("X-Session-ID", "public")
            cursor = find_with_projection(
                db.documents,
                {
                    "documentId": {"$in": doc_ids}, 
                    "$or": [{"sessionId": session_id}, {"sessionId": {"$exists": False}}]
                },
                meta_proj,
            )
        async for doc in cursor:
            docs_meta[doc.get("documentId")] = doc

    # Format final results
    formatted = []
    for r in results:
        doc_id = r.get("documentId")
        if not doc_id:
            continue
            
        meta = docs_meta.get(doc_id)
        if not meta:
            # Skip if document metadata not found in the current user's library
            continue
            
        # Normalize relevance score to 0-1 range for display
        score = min(1.0, max(0.0, r.get("relevanceScore", 0)))
        
        formatted.append({
            "documentId": doc_id,
            "title": meta.get("title", "Untitled Document"),
            "snippet": r.get("snippet", ""),
            "fullText": r.get("fullText", ""),
            "relevanceScore": round(score, 4),
            "authors": meta.get("authors", []) or meta.get("metadata", {}).get("authors", []),
            "year": meta.get("year") or meta.get("metadata", {}).get("year"),
            "section": r.get("section", "unknown"),
            "chunkIndex": r.get("chunkIndex", 0),
            "pageNumber": r.get("pageNumber") or (r.get("metadata") or {}).get("pageNumber"),
        })

    # Sort by relevance score descending
    formatted.sort(key=lambda x: x["relevanceScore"], reverse=True)

    # Final pagination
    start = (page - 1) * limit
    paginated = formatted[start:start + limit]

    return paginated
