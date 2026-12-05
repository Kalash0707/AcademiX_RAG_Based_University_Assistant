from fastapi import APIRouter, UploadFile, File, Form, Request, HTTPException, Response, Depends
from fastapi.responses import StreamingResponse, FileResponse
from ..pipelines import ml_process, ml_analyze
from ..config.database import get_database, find_with_projection
from ..core.dependencies import get_optional_current_user
from ..core.gemini_client import gemini_client
from ..core.groq_client import groq_client
from typing import List, Dict, Any, Optional
import uuid
from datetime import datetime, timezone
import io
import json
import logging
import os
import asyncio
import time
import hashlib
from datetime import timedelta

logger = logging.getLogger(__name__)

# Ensure uploads directory exists
UPLOAD_DIR = os.path.join(os.getcwd(), "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)
MAX_UPLOAD_BYTES = 50 * 1024 * 1024  # 50 MB max upload size

# Keep strong references to background ingestion tasks so GC never cancels them
_background_tasks: set[asyncio.Task] = set()


def _spawn_background_task(coro) -> asyncio.Task:
    task = asyncio.create_task(coro)
    _background_tasks.add(task)
    task.add_done_callback(_background_tasks.discard)
    return task


def _write_file_bytes(file_path: str, data: bytes) -> None:
    with open(file_path, "wb") as f:
        f.write(data)


async def _find_recent_duplicate(db, user_id: str, session_id: str, source_hash: str) -> Optional[dict]:
    """Return an active/very-recent identical ingestion job for the same owner to prevent duplicate retries."""
    if not source_hash:
        return None
    owner_filter: Dict[str, Any] = (
        {"userId": user_id}
        if user_id != "public"
        else {"sessionId": session_id, "userId": "public"}
    )
    cutoff_iso = (datetime.now(timezone.utc) - timedelta(seconds=60)).isoformat()
    existing = await db.documents.find_one({
        **owner_filter,
        "sourceHash": source_hash,
        "$or": [
            {"status": "processing"},
            {"status": "completed", "uploadDate": {"$gte": cutoff_iso}},
        ],
    })
    return existing

def serialize_doc(doc: dict) -> dict:
    """Serialize MongoDB document: convert ObjectId → string."""
    if doc and "_id" in doc:
        doc["_id"] = str(doc["_id"])
    return doc


router = APIRouter()


def get_session_id(request: Request) -> str:
    """Extract session ID from headers or query params; fallback to 'public'."""
    # Check headers first (standard for most requests)
    sid = request.headers.get("X-Session-ID")
    if sid:
        return sid
    # Check query params (used for sendBeacon cleanup)
    return request.query_params.get("sessionId", "public")


DOCUMENT_LIST_PROJECTION = {
    "content": 0,
    "report": 0,
    "reportSources": 0,
}


@router.get("")
async def get_documents(
    request: Request, 
    page: int = 1, 
    limit: int = 20,
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_current_user)
):
    t0 = time.perf_counter()
    page = max(1, page)
    limit = max(1, min(limit, 100))

    if current_user:
        query = {"userId": current_user["id"]}
    else:
        session_id = get_session_id(request)
        query = {"sessionId": session_id, "$or": [{"userId": "public"}, {"userId": {"$exists": False}}]}
    
    skip = (page - 1) * limit
    db = get_database()

    # Run count queries and metadata-only paginated fetch concurrently (1 RTT instead of 3)
    cursor = find_with_projection(db.documents, query, DOCUMENT_LIST_PROJECTION)
    cursor = cursor.sort("uploadDate", -1).skip(skip).limit(limit)

    total, completed_count, docs = await asyncio.gather(
        db.documents.count_documents(query),
        db.documents.count_documents({**query, "status": "completed"}),
        cursor.to_list(length=limit),
    )

    serialized_docs = []
    for doc in docs:
        d = dict(doc)
        # Ensure heavy text blobs are never leaked in listing responses
        d.pop("content", None)
        d.pop("report", None)
        d.pop("reportSources", None)
        serialized_docs.append(serialize_doc(d))

    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    logger.info(
        f"[Perf] GET /api/documents user={current_user['id'] if current_user else 'guest'} "
        f"page={page} limit={limit} returned={len(serialized_docs)}/{total} in {elapsed_ms:.0f}ms"
    )
    return {
        "documents": serialized_docs,
        "total": total,
        "completedCount": completed_count,
        "page": page,
        "limit": limit,
        "totalPages": (total + limit - 1) // limit
    }


@router.post("/session/clear")
async def clear_session_documents(request: Request):
    session_id = get_session_id(request)
    if session_id == "public":
        return {"message": "Public session not cleared"}
        
    db = get_database()
    # Find only guest/public docs for this session to clean up files and vector DB
    # CRITICAL: Authenticated users' documents must NEVER be touched!
    docs = await db.documents.find({
        "sessionId": session_id,
        "$or": [{"userId": "public"}, {"userId": {"$exists": False}}]
    }).to_list(length=1000)
    
    for doc in docs:
        doc_id = doc["documentId"]
        # Delete physical file
        file_path = os.path.join(UPLOAD_DIR, f"{doc_id}.pdf")
        if os.path.exists(file_path):
            try:
                os.remove(file_path)
            except Exception as e:
                logger.warning(f"Failed to delete file {file_path}: {e}")
            
        # Clean up vector embeddings
        try:
            from ..services.chroma_db import delete_document_chunks
            await delete_document_chunks(doc_id)
        except Exception:
            pass

    # Delete from MongoDB (Documents) - ONLY guest/public documents!
    await db.documents.delete_many({
        "sessionId": session_id,
        "$or": [{"userId": "public"}, {"userId": {"$exists": False}}]
    })
    
    # Delete chat history for all documents belonging to this guest session
    for doc in docs:
        await db.chat_history.delete_many({"document_id": doc["documentId"], "$or": [{"userId": "public"}, {"user_id": "public"}, {"user_id": {"$exists": False}}]})
    
    # Catch any leftover chats directly by sessionId for public/guest
    await db.chat_history.delete_many({"sessionId": session_id, "$or": [{"userId": "public"}, {"user_id": "public"}, {"user_id": {"$exists": False}}]})
    await db.chats.delete_many({"sessionId": session_id, "$or": [{"userId": "public"}, {"user_id": "public"}, {"user_id": {"$exists": False}}]})
        
    return {"message": f"Cleared {len(docs)} documents and associated history for session {session_id}"}


import re as _re

# Scoped in-memory store for asynchronous comparison jobs (pruned after 30 minutes)
_compare_jobs: Dict[str, Dict[str, Any]] = {}
_COMPARE_JOB_TTL_SECONDS = 1800


def _prune_old_compare_jobs() -> None:
    now = time.time()
    stale_ids = [
        jid for jid, job in _compare_jobs.items()
        if now - job.get("created_ts", now) > _COMPARE_JOB_TTL_SECONDS
    ]
    for jid in stale_ids:
        _compare_jobs.pop(jid, None)


def _compact_str(value: Any, max_len: int) -> str:
    if value is None:
        return ""
    if isinstance(value, dict):
        text = "; ".join(f"{k}: {v}" for k, v in value.items() if v)
    elif isinstance(value, list):
        text = "; ".join(str(x) for x in value if x)
    else:
        text = str(value)
    text = _re.sub(r"\s+", " ", text).strip()
    if len(text) <= max_len:
        return text
    return text[: max(0, max_len - 3)].rstrip() + "..."


def _extract_doc_comparison_context(
    doc: dict,
    doc_index: int,
    max_total_chars: int = 3200,
) -> dict:
    """
    Build a tightly token-budgeted, whitespace-normalized, page-annotated context
    for one document so 2-5 large documents always fit safely under Groq (8k TPM)
    and Gemini (16k TPM) free-tier limits.
    """
    raw_content = (doc.get("content") or "").strip()
    clean_content = _re.sub(r"\s+", " ", raw_content)
    analysis = doc.get("analysis") or {}
    page_count = max(1, int(doc.get("pageCount") or max(1, round(len(clean_content.split()) / 400))))

    # Compact structured metadata from pre-computed analysis
    summary_str = _compact_str(analysis.get("summary", ""), min(360, max_total_chars // 4))
    methodology_str = _compact_str(analysis.get("methodology", ""), min(240, max_total_chars // 6))
    results_str = _compact_str(analysis.get("results", ""), min(240, max_total_chars // 6))
    limitations_str = _compact_str(analysis.get("limitations", ""), min(180, max_total_chars // 8))
    raw_insights = analysis.get("keyInsights") or []
    insights_list = [_compact_str(x, 120) for x in raw_insights[:3] if x]

    meta_used = (
        len(summary_str)
        + len(methodology_str)
        + len(results_str)
        + len(limitations_str)
        + sum(len(x) for x in insights_list)
    )
    excerpt_budget = max(600, max_total_chars - meta_used)

    excerpts: list[str] = []
    if clean_content:
        if len(clean_content) <= excerpt_budget:
            excerpts.append(f"[Doc {doc_index}, Page 1] {clean_content}")
        else:
            chunk = max(200, excerpt_budget // 3)
            mid_start = max(0, (len(clean_content) // 2) - (chunk // 2))
            end_start = max(0, len(clean_content) - chunk)
            mid_page = max(1, min(page_count, round(page_count / 2)))
            excerpts.append(f"[Doc {doc_index}, Page 1] {clean_content[:chunk].strip()}")
            excerpts.append(f"[Doc {doc_index}, Page {mid_page}] {clean_content[mid_start:mid_start + chunk].strip()}")
            excerpts.append(f"[Doc {doc_index}, Page {page_count}] {clean_content[end_start:].strip()}")

    return {
        "sourceTag": f"Doc {doc_index}",
        "id": doc.get("documentId") or doc.get("id"),
        "title": _compact_str(doc.get("title", "Untitled"), 120),
        "authors": (doc.get("authors") or [])[:3],
        "year": doc.get("year"),
        "pageCount": page_count,
        "summary": summary_str,
        "methodology": methodology_str,
        "results": results_str,
        "keyInsights": insights_list,
        "limitations": limitations_str,
        "groundedExcerpts": " | ".join(excerpts),
    }


def _build_compare_prompt(ordered_docs: list[dict], language: str, total_char_budget: int = 9000) -> str:
    """Construct a token-safe, 13-section grounded comparison prompt."""
    per_doc_budget = max(1400, total_char_budget // max(1, len(ordered_docs)))
    papers_context = [
        _extract_doc_comparison_context(doc, idx, max_total_chars=per_doc_budget)
        for idx, doc in enumerate(ordered_docs, start=1)
    ]

    compare_lang_directive = ""
    if language != "English (US)":
        if language == "Hindi":
            compare_lang_directive = (
                "\n- CRITICAL LANGUAGE REQUIREMENT: Write ALL JSON string values in natural, accurate academic Hindi (हिंदी, Devanagari script). "
                "Keep ALL JSON property keys strictly in English. Keep real document titles, [Doc N, Page X] citations, statistics, and technical terms accurate. "
                "Do NOT reply in English."
            )
        else:
            compare_lang_directive = (
                f"\n- CRITICAL LANGUAGE REQUIREMENT: Write ALL JSON string values in natural academic {language}. "
                "Keep ALL JSON property keys strictly in English. Preserve real document titles, [Doc N, Page X] citations, and statistics."
            )

    doc_tags = [f"Doc {i}" for i in range(1, len(ordered_docs) + 1)]
    values_example = ", ".join(f'"{tag}": "..."' for tag in doc_tags)

    return f"""You are an expert academic research analyst. Compare the {len(ordered_docs)} research documents below strictly using their provided content and analyses. Return ONLY a single valid JSON object.

Documents:
{json.dumps(papers_context, ensure_ascii=False)}

Rules:
- Return ONLY valid JSON (no markdown fences, no commentary outside JSON).
- Ground EVERY statement strictly in the provided documents. Never invent metrics, quotations, findings, or page numbers. If methodology or another detail is absent in a document, state that explicitly.
- Refer to documents by their actual titles alongside inline citations like [Doc 1, Page 1], [Doc 2, Page 3].
- Include ALL 13 report sections in the JSON schema below.{compare_lang_directive}

Required JSON schema:
{{
  "overview": "2-3 paragraph comparative overview synthesizing scope and relationship across all selected documents with [Doc N, Page X] citations.",
  "documentSummaries": [
    {{"sourceTag": "Doc 1", "documentId": "<id>", "title": "<exact title>", "summary": "Concise 2-4 sentence grounded summary [Doc 1, Page 1]."}}
  ],
  "commonTopics": ["Shared topic 1 [Doc 1, Page 1; Doc 2, Page 1]", "Shared topic 2 ..."],
  "similarities": ["Concrete similarity 1 with citations...", "Concrete similarity 2..."],
  "keyDifferences": ["Concrete difference 1 contrasting documents by title with citations...", "Concrete difference 2..."],
  "objectivesComparison": "Focused comparison of research objectives/questions across the documents with citations.",
  "methodologyComparison": "Focused comparison of research methods, datasets, or approaches (note if a document lacks explicit methodology).",
  "findingsComparison": "Focused comparison of empirical/conceptual findings and quantitative outcomes with citations.",
  "strengthsByDocument": [
    {{"sourceTag": "Doc 1", "documentId": "<id>", "title": "<exact title>", "strengths": ["Grounded strength 1 [Doc 1, Page X]", "Strength 2"]}}
  ],
  "limitationsByDocument": [
    {{"sourceTag": "Doc 1", "documentId": "<id>", "title": "<exact title>", "limitations": ["Grounded limitation or missing detail 1 [Doc 1, Page X]"]}}
  ],
  "overallAnalysis": "Integrated cross-document synthesis evaluating trade-offs, complementarity, and research gaps.",
  "finalConclusion": "Clear final conclusion summarizing actionable takeaways across the compared documents.",
  "sourceReferences": [
    {{"sourceTag": "Doc 1", "documentId": "<id>", "title": "<exact title>", "citationNote": "Pages/sections referenced in this comparison."}}
  ],
  "researchGaps": ["Research gap 1...", "Research gap 2..."],
  "novelOpportunities": ["Future synthesis opportunity 1..."],
  "comparisonTable": [
    {{"dimension": "Main Topic", "values": {{{values_example}}}, "paperA": "...", "paperB": "...", "comparison": "..."}},
    {{"dimension": "Research Objectives", "values": {{{values_example}}}, "paperA": "...", "paperB": "...", "comparison": "..."}},
    {{"dimension": "Methodology", "values": {{{values_example}}}, "paperA": "...", "paperB": "...", "comparison": "..."}},
    {{"dimension": "Findings & Results", "values": {{{values_example}}}, "paperA": "...", "paperB": "...", "comparison": "..."}},
    {{"dimension": "Similarities", "values": {{{values_example}}}, "paperA": "...", "paperB": "...", "comparison": "..."}},
    {{"dimension": "Key Differences", "values": {{{values_example}}}, "paperA": "...", "paperB": "...", "comparison": "..."}},
    {{"dimension": "Strengths & Limitations", "values": {{{values_example}}}, "paperA": "...", "paperB": "...", "comparison": "..."}},
    {{"dimension": "Overall Conclusion", "values": {{{values_example}}}, "paperA": "...", "paperB": "...", "comparison": "..."}}
  ]
}}
"""


def _parse_compare_json(raw_text: str) -> Optional[dict]:
    cleaned = (raw_text or "").strip()
    if not cleaned:
        return None
    if cleaned.startswith("```"):
        cleaned = _re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = _re.sub(r"\s*```$", "", cleaned)
    try:
        parsed = json.loads(cleaned)
        if isinstance(parsed, dict):
            return parsed
    except Exception:
        pass
    match = _re.search(r"\{.*\}", cleaned, _re.DOTALL)
    if match:
        try:
            parsed = json.loads(match.group(0))
            if isinstance(parsed, dict):
                return parsed
        except Exception:
            return None
    return None


def _classify_compare_provider_error(exc: Optional[Exception]) -> tuple[str, bool]:
    """Return (specific user-friendly message, retryable) for LLM provider failures."""
    if exc is None:
        return ("AI provider returned an incomplete comparison response. Click Retry to try again.", True)
    msg = str(exc).lower()
    if "429" in msg or "rate_limit" in msg or "resource_exhausted" in msg or "quota" in msg:
        return ("AI provider rate limit was temporarily reached. Please wait a few seconds and click Retry.", True)
    if "413" in msg or "payload too large" in msg or "request too large" in msg:
        return ("Selected documents exceeded the AI model's single-request token limit. Try comparing fewer documents or retry.", True)
    if "timeout" in msg or "timed out" in msg or "connection" in msg or "503" in msg or "502" in msg:
        return ("AI provider is temporarily unavailable or timed out. Please click Retry shortly.", True)
    if "api_key" in msg or "401" in msg or "403" in msg or "permission" in msg:
        return ("AI provider authentication failed. Please check backend API key configuration.", False)
    return (f"Comparison failed due to an AI provider error: {str(exc)[:180]}", True)


async def _validate_and_load_compare_docs(
    request: Request,
    body: Dict[str, Any],
    current_user: Optional[Dict[str, Any]],
) -> tuple[list[dict], str, str, str]:
    """Validate IDs, ownership, and content sufficiency; returns (ordered_docs, language, owner_id, session_id)."""
    document_ids = body.get("documentIds", [])
    if not isinstance(document_ids, list):
        raise HTTPException(status_code=400, detail="documentIds must be an array.")

    unique_ids = list(dict.fromkeys(str(did).strip() for did in document_ids if str(did).strip()))
    if len(unique_ids) < 2:
        raise HTTPException(status_code=400, detail="Please select at least 2 distinct documents to compare.")
    if len(unique_ids) > 5:
        raise HTTPException(status_code=400, detail="You can compare up to 5 documents at a time.")

    db = get_database()
    session_id = get_session_id(request)
    owner_id = current_user["id"] if current_user else "public"

    compare_proj = {
        "documentId": 1,
        "id": 1,
        "title": 1,
        "authors": 1,
        "year": 1,
        "status": 1,
        "pageCount": 1,
        "content": 1,
        "analysis": 1,
        "userId": 1,
        "sessionId": 1,
    }
    if current_user:
        docs = await find_with_projection(
            db.documents,
            {"documentId": {"$in": unique_ids}, "userId": current_user["id"]},
            compare_proj,
        ).to_list(length=20)
    else:
        docs = await find_with_projection(
            db.documents,
            {
                "documentId": {"$in": unique_ids},
                "$or": [{"sessionId": session_id}, {"sessionId": {"$exists": False}}],
                "$and": [{"$or": [{"userId": "public"}, {"userId": {"$exists": False}}]}],
            },
            compare_proj,
        ).to_list(length=20)

    docs_by_id = {d.get("documentId"): d for d in docs}
    missing_ids = [did for did in unique_ids if did not in docs_by_id]
    if missing_ids:
        raise HTTPException(
            status_code=404,
            detail="Selected documents could not be found or do not belong to your account.",
        )

    ordered_docs = [docs_by_id[did] for did in unique_ids]

    for doc in ordered_docs:
        content_len = len((doc.get("content") or "").strip())
        summary_len = len(((doc.get("analysis") or {}).get("summary") or "").strip())
        if content_len < 30 and summary_len < 30:
            raise HTTPException(
                status_code=422,
                detail=f"Document '{doc.get('title', doc.get('documentId'))}' contains insufficient readable content for comparison. Please wait for processing to finish or re-upload.",
            )

    from ..pipelines.ml_chat import normalize_language
    raw_lang = body.get("language") or request.headers.get("X-App-Language") or "English (US)"
    language = normalize_language(raw_lang)
    return ordered_docs, language, owner_id, session_id


async def _execute_comparison_llm(
    ordered_docs: list[dict],
    language: str,
    progress_cb=None,
) -> dict:
    """Execute budgeted multi-provider comparison LLM synthesis and normalize all 13 sections."""
    t0 = time.perf_counter()
    if progress_cb:
        progress_cb(35, "extracting_context", "Extracting grounded passages from selected documents...")

    prompt = _build_compare_prompt(ordered_docs, language, total_char_budget=9000)

    if progress_cb:
        progress_cb(60, "synthesizing", f"Synthesizing cross-document analysis ({language})...")

    try:
        from ..config.settings import settings as _settings
        primary_provider = _settings.LLM_PROVIDER.lower()
    except Exception:
        primary_provider = "groq"

    parsed: Optional[dict] = None
    provider_used: Optional[str] = None
    last_error: Optional[Exception] = None

    async def _try_groq(active_prompt: str) -> tuple[Optional[dict], Optional[str], Optional[Exception]]:
        try:
            raw = await groq_client.chat_completion_async(
                messages=[{"role": "user", "content": active_prompt}],
                temperature=0.2,
                max_tokens=3200,
                reasoning_effort="low",
            )
            p = _parse_compare_json(raw)
            if p:
                return p, f"groq:{groq_client.active_model}", None
            logger.warning(f"[Compare] Groq returned unparseable/empty JSON ({len(raw)} chars)")
            return None, None, ValueError("Groq returned incomplete JSON")
        except Exception as e:
            return None, None, e

    async def _try_gemini(active_prompt: str) -> tuple[Optional[dict], Optional[str], Optional[Exception]]:
        try:
            raw = await asyncio.to_thread(
                gemini_client.generate_content,
                model=gemini_client.chat_model_name,
                prompt=active_prompt,
            )
            p = _parse_compare_json(raw)
            if p:
                return p, f"gemini:{gemini_client.chat_model_name}", None
            logger.warning(f"[Compare] Gemini returned unparseable/empty JSON ({len(raw)} chars)")
            return None, None, ValueError("Gemini returned incomplete JSON")
        except Exception as e:
            return None, None, e

    providers_order = [_try_gemini, _try_groq] if primary_provider == "gemini" else [_try_groq, _try_gemini]

    for idx, fn in enumerate(providers_order):
        p, prov, err = await fn(prompt)
        if p:
            parsed, provider_used = p, prov
            break
        last_error = err
        logger.warning(f"[Compare] Provider attempt {idx + 1} failed: {err}")
        # If token/payload limit hit, compact the prompt before trying next provider (or retrying)
        if err and any(k in str(err).lower() for k in ("413", "too large", "token", "quota")):
            compact_prompt = _build_compare_prompt(ordered_docs, language, total_char_budget=5200)
            prompt = compact_prompt
            # If Groq failed strictly on 413, give Groq one immediate compact retry before Gemini
            if fn is _try_groq and ("413" in str(err).lower() or "too large" in str(err).lower()):
                p2, prov2, err2 = await _try_groq(compact_prompt)
                if p2:
                    parsed, provider_used = p2, prov2
                    break
                last_error = err2
        if progress_cb and idx == 0:
            progress_cb(75, "fallback", "Switching to backup AI provider for synthesis...")

    if not parsed:
        err_msg, retryable = _classify_compare_provider_error(last_error)
        logger.error(f"[Compare] All providers failed (last_error={last_error})")
        raise HTTPException(
            status_code=503,
            detail=err_msg,
            headers={"X-Retryable": "true" if retryable else "false"},
        )

    if progress_cb:
        progress_cb(90, "formatting", "Structuring final comparison report...")

    doc_entries = [
        {
            "id": d.get("documentId"),
            "title": d.get("title", "Untitled"),
            "sourceTag": f"Doc {i}",
            "authors": d.get("authors", []),
            "year": d.get("year"),
        }
        for i, d in enumerate(ordered_docs, start=1)
    ]

    # Normalize & guarantee all 13 sections with safe defaults (using actual document metadata, never fake findings)
    overview = parsed.get("overview") or parsed.get("summary") or ""
    common_topics = parsed.get("commonTopics") or parsed.get("commonThemes") or []
    key_differences = parsed.get("keyDifferences") or parsed.get("conflictingFindings") or []
    final_conclusion = parsed.get("finalConclusion") or parsed.get("overallConclusion") or ""

    doc_summaries = parsed.get("documentSummaries") or []
    if not doc_summaries:
        doc_summaries = [
            {
                "sourceTag": f"Doc {i}",
                "documentId": d.get("documentId"),
                "title": d.get("title", "Untitled"),
                "summary": (d.get("analysis") or {}).get("summary", ""),
            }
            for i, d in enumerate(ordered_docs, start=1)
        ]

    source_refs = parsed.get("sourceReferences") or [
        {
            "sourceTag": f"Doc {i}",
            "documentId": d.get("documentId"),
            "title": d.get("title", "Untitled"),
            "citationNote": f"Primary source document ({d.get('pageCount') or 1} pages).",
        }
        for i, d in enumerate(ordered_docs, start=1)
    ]

    # Ensure every comparisonTable row has values keyed by sourceTag + paperA/paperB aliases
    normalized_table = []
    for row in parsed.get("comparisonTable") or []:
        if not isinstance(row, dict):
            continue
        vals = row.get("values") if isinstance(row.get("values"), dict) else {}
        if not vals:
            if row.get("paperA"):
                vals["Doc 1"] = row["paperA"]
            if row.get("paperB"):
                vals["Doc 2"] = row["paperB"]
        normalized_table.append({
            "dimension": row.get("dimension", ""),
            "values": vals,
            "paperA": row.get("paperA") or vals.get("Doc 1", ""),
            "paperB": row.get("paperB") or vals.get("Doc 2", ""),
            "comparison": row.get("comparison", ""),
        })

    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    logger.info(
        f"[Perf] Compare completed docs={len(ordered_docs)} lang={language} "
        f"provider={provider_used} in {elapsed_ms:.0f}ms"
    )

    return {
        # Full 13-section report fields
        "overview": overview,
        "summary": overview,  # backwards-compatible alias
        "documentSummaries": doc_summaries,
        "commonTopics": common_topics,
        "commonThemes": common_topics,  # backwards-compatible alias
        "similarities": parsed.get("similarities") or [],
        "keyDifferences": key_differences,
        "conflictingFindings": key_differences,  # backwards-compatible alias
        "objectivesComparison": parsed.get("objectivesComparison") or "",
        "methodologyComparison": parsed.get("methodologyComparison") or "",
        "findingsComparison": parsed.get("findingsComparison") or "",
        "strengthsByDocument": parsed.get("strengthsByDocument") or [],
        "limitationsByDocument": parsed.get("limitationsByDocument") or [],
        "overallAnalysis": parsed.get("overallAnalysis") or "",
        "finalConclusion": final_conclusion,
        "overallConclusion": final_conclusion,  # backwards-compatible alias
        "sourceReferences": source_refs,
        # Additional structured artifacts
        "researchGaps": parsed.get("researchGaps") or [],
        "novelOpportunities": parsed.get("novelOpportunities") or [],
        "features": parsed.get("features") or [],
        "comparisonTable": normalized_table,
        "documents": doc_entries,
        "language": language,
        "provider": provider_used,
        "processingTimeMs": round(elapsed_ms),
        "aiGenerated": True,
    }


@router.post("/compare/start")
async def start_compare_documents(
    request: Request,
    body: Dict[str, Any],
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
):
    """
    Start an asynchronous comparison job and return a jobId immediately.
    Prevents frontend/proxy HTTP timeouts when comparing large documents or
    when LLM providers experience transient rate limits.
    """
    _prune_old_compare_jobs()
    ordered_docs, language, owner_id, session_id = await _validate_and_load_compare_docs(
        request, body, current_user
    )

    job_id = f"cmp_{uuid.uuid4().hex[:12]}"
    _compare_jobs[job_id] = {
        "jobId": job_id,
        "ownerId": owner_id,
        "sessionId": session_id,
        "status": "processing",
        "progress": 15,
        "stage": "queued",
        "stageLabel": "Documents validated. Preparing comparison...",
        "result": None,
        "error": None,
        "retryable": True,
        "created_ts": time.time(),
    }

    async def _worker():
        def _update(pct: int, stage: str, label: str):
            job = _compare_jobs.get(job_id)
            if job:
                job["progress"] = pct
                job["stage"] = stage
                job["stageLabel"] = label

        try:
            result = await _execute_comparison_llm(ordered_docs, language, progress_cb=_update)
            job = _compare_jobs.get(job_id)
            if job:
                job["status"] = "completed"
                job["progress"] = 100
                job["stage"] = "completed"
                job["stageLabel"] = "Comparison report ready"
                job["result"] = result
                job["error"] = None
        except HTTPException as he:
            job = _compare_jobs.get(job_id)
            if job:
                job["status"] = "error"
                job["progress"] = 100
                job["stage"] = "failed"
                job["stageLabel"] = "Comparison failed"
                job["error"] = he.detail
                job["retryable"] = (he.headers or {}).get("X-Retryable", "true") == "true"
        except Exception as e:
            err_msg, retryable = _classify_compare_provider_error(e)
            job = _compare_jobs.get(job_id)
            if job:
                job["status"] = "error"
                job["progress"] = 100
                job["stage"] = "failed"
                job["stageLabel"] = "Comparison failed"
                job["error"] = err_msg
                job["retryable"] = retryable

    _spawn_background_task(_worker())

    return {
        "jobId": job_id,
        "status": "processing",
        "progress": 15,
        "stage": "queued",
        "stageLabel": "Documents validated. Preparing comparison...",
    }


@router.get("/compare/status/{job_id}")
async def get_compare_status(
    request: Request,
    job_id: str,
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
):
    """Poll status and retrieve completed result for an asynchronous comparison job."""
    job = _compare_jobs.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Comparison job not found or expired.")

    owner_id = current_user["id"] if current_user else "public"
    session_id = get_session_id(request)
    if job["ownerId"] != owner_id or (owner_id == "public" and job["sessionId"] != session_id):
        raise HTTPException(status_code=404, detail="Comparison job not found or access denied.")

    return {
        "jobId": job["jobId"],
        "status": job["status"],
        "progress": job["progress"],
        "stage": job["stage"],
        "stageLabel": job["stageLabel"],
        "result": job["result"],
        "error": job["error"],
        "retryable": job["retryable"],
    }


@router.post("/compare")
async def compare_documents(
    request: Request, 
    body: Dict[str, Any],
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_current_user)
):
    """Direct synchronous comparison endpoint (uses the same budgeted 13-section pipeline)."""
    ordered_docs, language, _, _ = await _validate_and_load_compare_docs(
        request, body, current_user
    )
    return await _execute_comparison_llm(ordered_docs, language)


@router.get("/{document_id}/view")
async def view_document(
    request: Request, 
    document_id: str,
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_current_user)
):
    db = get_database()
    if current_user:
        doc = await db.documents.find_one({"documentId": document_id, "userId": current_user["id"]})
    else:
        session_id = get_session_id(request)
        doc = await db.documents.find_one({
            "documentId": document_id, 
            "$or": [{"sessionId": session_id}, {"sessionId": {"$exists": False}}]
        })
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found or access denied")

    # Detect if it's a text/url source vs PDF
    is_text_source = document_id.startswith("doc_") or "sourceUrl" in doc
    mime_type = "text/plain" if is_text_source else "application/pdf"

    return {
        "documentId": document_id,
        "name": doc.get("title", "Document"),
        "mimeType": mime_type,
        "viewUrl": f"/api/documents/{document_id}/download",
        "isTextSource": is_text_source
    }


@router.get("/{document_id}/download")
async def download_document(
    request: Request, 
    document_id: str, 
    inline: bool = False,
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_current_user)
):
    db = get_database()
    if current_user:
        doc = await db.documents.find_one({"documentId": document_id, "userId": current_user["id"]})
    else:
        session_id = get_session_id(request)
        doc = await db.documents.find_one({
            "documentId": document_id, 
            "$or": [{"sessionId": session_id}, {"sessionId": {"$exists": False}}]
        })
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found or access denied")

    # Handle text/url sources by returning the content
    is_text_source = document_id.startswith("doc_") or "sourceUrl" in doc
    if is_text_source:
        content = doc.get("content", "")
        if inline:
            return Response(content, media_type="text/plain")
        
        filename = f"{doc.get('title', 'document')}.txt"
        return Response(
            content, 
            media_type="text/plain",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'}
        )

    file_path_docx = os.path.join(UPLOAD_DIR, f"{document_id}.docx")
    file_path_pdf = os.path.join(UPLOAD_DIR, f"{document_id}.pdf")
    if os.path.exists(file_path_docx):
        if inline:
            return FileResponse(file_path_docx, media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document")
        return FileResponse(
            file_path_docx, 
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document", 
            filename=f"{doc.get('title', 'document')}.docx"
        )
    elif os.path.exists(file_path_pdf):
        if inline:
            return FileResponse(file_path_pdf, media_type="application/pdf")
        return FileResponse(
            file_path_pdf, 
            media_type="application/pdf", 
            filename=f"{doc.get('title', 'document')}.pdf"
        )
    
    # Fallback to the placeholder only if file is missing
    pdf_bytes = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R>>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1>>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n4 0 obj\n<< /Length 44 >>\nstream\nBT /F1 24 Tf 50 150 Td (Original File Not Found) Tj ET\nendstream\nendobj\n5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\nxref\n0 6\n0000000000 65535 f \n0000000010 00000 n \n0000000061 00000 n \n0000000112 00000 n \n0000000207 00000 n \n0000000285 00000 n \ntrailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n350\n%%EOF"
    return StreamingResponse(io.BytesIO(pdf_bytes), media_type="application/pdf")


@router.delete("/{document_id}")
async def delete_document(
    request: Request, 
    document_id: str,
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_current_user)
):
    db = get_database()
    
    # Check if doc exists and belongs to current user or guest session
    if current_user:
        doc = await db.documents.find_one({"documentId": document_id, "userId": current_user["id"]})
    else:
        session_id = get_session_id(request)
        doc = await db.documents.find_one({
            "documentId": document_id, 
            "$or": [{"sessionId": session_id}, {"sessionId": {"$exists": False}}]
        })
    if not doc:
         raise HTTPException(status_code=404, detail="Document not found or access denied")

    result = await db.documents.delete_one({"documentId": document_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Document not found or access denied")

    # Delete physical file
    for ext in [".pdf", ".docx"]:
        fpath = os.path.join(UPLOAD_DIR, f"{document_id}{ext}")
        if os.path.exists(fpath):
            try:
                os.remove(fpath)
            except Exception as e:
                logger.warning(f"Failed to delete file {fpath}: {e}")

    # Clean up vector embeddings from ChromaDB
    try:
        from ..services.chroma_db import delete_document_chunks
        await delete_document_chunks(document_id)
    except Exception as e:
        logger.warning(f"Failed to delete ChromaDB chunks for {document_id}: {e}")

    # Clean up chat history
    try:
        await db.chat_history.delete_many({"document_id": document_id})
        await db.chats.delete_many({"document_id": document_id})
    except Exception:
        pass

    return {"message": "Document deleted successfully"}


@router.get("/{document_id}")
async def get_document(
    request: Request, 
    document_id: str,
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_current_user)
):
    db = get_database()
    if current_user:
        doc = await db.documents.find_one({"documentId": document_id, "userId": current_user["id"]})
    else:
        session_id = get_session_id(request)
        doc = await db.documents.find_one({
            "documentId": document_id,
            "$or": [{"sessionId": session_id}, {"sessionId": {"$exists": False}}]
        })
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    
    if "_id" in doc:
        doc["_id"] = str(doc["_id"])
    return doc


@router.get("/{document_id}/analytics")
async def get_document_analytics(
    request: Request, 
    document_id: str,
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_current_user)
):
    db = get_database()
    if current_user:
        doc = await db.documents.find_one({"documentId": document_id, "userId": current_user["id"]})
    else:
        session_id = get_session_id(request)
        doc = await db.documents.find_one({
            "documentId": document_id,
            "$or": [{"sessionId": session_id}, {"sessionId": {"$exists": False}}]
        })
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    
    return {
        "document_id": document_id,
        "title": doc.get("title", "Untitled"),
        "analytics": doc.get("analysis", {})
    }


async def _process_ingestion_job(
    document_id: str,
    job_type: str,
    source_data: Any,
    meta: Dict[str, Any]
):
    """
    Background worker for asynchronous document ingestion, extraction,
    vector embedding, and semantic analysis. Updates MongoDB progress.
    """
    from app.pipelines.ml_process import process_text_pipeline, extract_text_from_pdf, extract_text_from_docx
    from app.pipelines.ml_analyze import analyze_document_pipeline
    from app.services.ingestion_service import document_ingestion_service

    db = get_database()
    user_id = str(meta.get("userId") or "public").strip()
    title = meta.get("title", "Untitled Document")
    filename = meta.get("filename", "document")
    language = meta.get("language", "English (US)")

    try:
        # Step 1: Extraction
        await db.documents.update_one(
            {"documentId": document_id},
            {"$set": {"status": "processing", "progress": 25, "stage": "extracting"}}
        )

        full_text = ""
        page_count = 1
        if job_type == "file":
            file_bytes = source_data
            ext = os.path.splitext(filename)[1].lower()
            if ext == ".docx":
                full_text, page_count = await asyncio.to_thread(extract_text_from_docx, file_bytes, filename)
            elif ext == ".pdf":
                full_text, page_count = await extract_text_from_pdf(file_bytes, filename)
            else:
                raise ValueError(f"Unsupported file format '{ext}'. Please upload a .pdf or .docx file.")
        elif job_type == "url":
            url = source_data
            full_text = await document_ingestion_service.extract_text_from_url(url)
            page_count = max(1, round(len(full_text.split()) / 400))
        elif job_type == "text":
            full_text = source_data
            page_count = max(1, round(len(full_text.split()) / 400))

        if not full_text or not full_text.strip():
            raise ValueError(f"No readable text content could be extracted from this {job_type} source.")

        # Step 2: Vectorization & Chunking (single pass, preserves userId and pageCount)
        await db.documents.update_one(
            {"documentId": document_id},
            {"$set": {"progress": 55, "stage": "vectorizing", "content": full_text, "pageCount": page_count}}
        )

        cleaned_text = full_text
        try:
            text_res = await process_text_pipeline(
                text=full_text,
                metadata={"documentId": document_id, "userId": user_id},
                page_count=page_count,
                filename=filename
            )
            cleaned_text = text_res.get("fullText") or full_text
        except Exception as ve:
            logger.warning(f"Vector indexing warning for {document_id}: {ve}")

        # Step 3: Analysis
        await db.documents.update_one(
            {"documentId": document_id},
            {"$set": {"progress": 80, "stage": "analyzing"}}
        )

        try:
            analysis = await analyze_document_pipeline(
                document_id=document_id,
                full_text=cleaned_text,
                title=title,
                language=language
            )
        except Exception as ae:
            logger.warning(f"Analysis pipeline warning for {document_id}: {ae}")
            analysis = {
                "summary": "Document processed and indexed successfully.",
                "keyInsights": [],
                "complexity": "Unknown",
                "readingTime": max(1, round(len(cleaned_text.split()) / 200)),
                "confidenceScore": 0.8
            }

        # Step 4: Mark Complete
        await db.documents.update_one(
            {"documentId": document_id},
            {
                "$set": {
                    "content": cleaned_text,
                    "pageCount": page_count,
                    "analysis": analysis,
                    "keywords": analysis.get("keyInsights", []) or [],
                    "status": "completed",
                    "progress": 100,
                    "stage": "ready",
                    "error": None
                }
            }
        )
        logger.info(f"Ingestion job complete for doc={document_id}")

    except Exception as e:
        logger.error(f"Ingestion job failed for doc={document_id}: {e}", exc_info=True)
        await db.documents.update_one(
            {"documentId": document_id},
            {
                "$set": {
                    "status": "error",
                    "error": str(e),
                    "progress": 100,
                    "stage": "failed"
                }
            }
        )


@router.post("/upload")
async def upload_document(
    request: Request,
    file: UploadFile = File(...), 
    title: str = Form(None), 
    author: str = Form(None),
    collection: str = Form(None),
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_current_user)
):
    session_id = get_session_id(request)
    user_id = current_user["id"] if current_user else "public"
    language = request.headers.get("X-App-Language", "English (US)")
    db = get_database()
    document_id = str(uuid.uuid4())

    filename = file.filename or "uploaded_file"
    ext = os.path.splitext(filename)[1].lower()

    if ext == ".doc":
        raise HTTPException(
            status_code=400,
            detail="Legacy binary .doc files are not supported. Please save or convert your document to .docx or .pdf."
        )
    if ext not in [".pdf", ".docx"]:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file format '{ext}'. Please upload a .pdf or .docx file."
        )

    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(file_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Uploaded file exceeds the 50 MB size limit.")

    # Idempotent retry guard: return active/recent identical upload for same owner
    source_hash = hashlib.sha256(file_bytes).hexdigest()
    existing_doc = await _find_recent_duplicate(db, user_id, session_id, source_hash)
    if existing_doc:
        logger.info(f"[Upload] Deduplicated retried file upload for user={user_id} -> doc={existing_doc.get('documentId')}")
        return {
            "message": "Duplicate upload request detected; returning existing document job.",
            "jobId": existing_doc.get("documentId"),
            "document": serialize_doc(dict(existing_doc)),
            "deduplicated": True,
        }

    # Save file to disk off the event loop with proper extension
    file_path = os.path.join(UPLOAD_DIR, f"{document_id}{ext}")
    await asyncio.to_thread(_write_file_bytes, file_path, file_bytes)

    doc_title = title or filename.rsplit(".", 1)[0]
    document = {
        "documentId": document_id,
        "id": document_id,
        "sessionId": session_id,
        "filename": filename,
        "sourceHash": source_hash,
        "content": "",
        "title": doc_title,
        "status": "processing",
        "progress": 10,
        "stage": "queued",
        "error": None,
        "analysis": {},
        "keywords": [],
        "uploadDate": datetime.now(timezone.utc).isoformat(),
        "year": datetime.now(timezone.utc).year,
        "authors": [author] if author else [],
        "fileUrl": f"/api/documents/{document_id}/download",
        "userId": user_id,
        "collection": collection,
    }

    await db.documents.insert_one(document)

    # Launch asynchronous background ingestion with strong task reference
    _spawn_background_task(
        _process_ingestion_job(
            document_id=document_id,
            job_type="file",
            source_data=file_bytes,
            meta={
                "filename": filename,
                "title": doc_title,
                "author": author,
                "userId": user_id,
                "sessionId": session_id,
                "collection": collection,
                "language": language,
            }
        )
    )

    return {
        "message": "Upload initiated successfully",
        "jobId": document_id,
        "document": serialize_doc(document)
    }


@router.post("/upload-url")
async def upload_url(
    request: Request, 
    body: Dict[str, str],
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_current_user)
):
    url = (body.get("url") or "").strip()
    if not url:
        raise HTTPException(status_code=400, detail="URL is required")
    if not (url.startswith("http://") or url.startswith("https://")):
        raise HTTPException(status_code=400, detail="Invalid URL. Please enter a valid URL starting with http:// or https://")

    session_id = get_session_id(request)
    user_id = current_user["id"] if current_user else "public"
    language = body.get("language") or request.headers.get("X-App-Language", "English (US)")
    document_id = f"doc_{uuid.uuid4().hex[:8]}"
    title = body.get("title") or url.split("/")[-1] or "URL Document"

    db = get_database()
    source_hash = hashlib.sha256(f"url:{url}".encode("utf-8")).hexdigest()
    existing_doc = await _find_recent_duplicate(db, user_id, session_id, source_hash)
    if existing_doc:
        logger.info(f"[UploadURL] Deduplicated retried URL upload for user={user_id} -> doc={existing_doc.get('documentId')}")
        return {
            "message": "Duplicate URL request detected; returning existing document job.",
            "jobId": existing_doc.get("documentId"),
            "document": serialize_doc(dict(existing_doc)),
            "deduplicated": True,
        }

    doc_entry = {
        "documentId": document_id,
        "id": document_id,
        "sessionId": session_id,
        "title": title,
        "uploadDate": datetime.now(timezone.utc).isoformat(),
        "status": "processing",
        "progress": 10,
        "stage": "queued",
        "error": None,
        "sourceUrl": url,
        "sourceHash": source_hash,
        "content": "",
        "analysis": {},
        "keywords": [],
        "userId": user_id,
        "collection": body.get("collection")
    }

    await db.documents.insert_one(doc_entry)

    # Launch asynchronous background ingestion with strong task reference
    _spawn_background_task(
        _process_ingestion_job(
            document_id=document_id,
            job_type="url",
            source_data=url,
            meta={
                "filename": url,
                "title": title,
                "userId": user_id,
                "sessionId": session_id,
                "collection": body.get("collection"),
                "language": language,
            }
        )
    )

    return {
        "message": "URL upload initiated successfully",
        "jobId": document_id,
        "document": serialize_doc(doc_entry)
    }


@router.post("/upload-text")
async def upload_text(
    request: Request, 
    body: Dict[str, str],
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_current_user)
):
    text = (body.get("text") or "").strip()
    if not text:
        raise HTTPException(status_code=400, detail="Text is required")

    session_id = get_session_id(request)
    user_id = current_user["id"] if current_user else "public"
    language = body.get("language") or request.headers.get("X-App-Language", "English (US)")
    document_id = f"doc_{uuid.uuid4().hex[:8]}"
    title = body.get("title") or "Pasted Text Document"

    db = get_database()
    source_hash = hashlib.sha256(f"text:{text}".encode("utf-8")).hexdigest()
    existing_doc = await _find_recent_duplicate(db, user_id, session_id, source_hash)
    if existing_doc:
        logger.info(f"[UploadText] Deduplicated retried text upload for user={user_id} -> doc={existing_doc.get('documentId')}")
        return {
            "message": "Duplicate text request detected; returning existing document job.",
            "jobId": existing_doc.get("documentId"),
            "document": serialize_doc(dict(existing_doc)),
            "deduplicated": True,
        }

    doc_entry = {
        "documentId": document_id,
        "id": document_id,
        "sessionId": session_id,
        "title": title,
        "uploadDate": datetime.now(timezone.utc).isoformat(),
        "status": "processing",
        "progress": 10,
        "stage": "queued",
        "error": None,
        "sourceHash": source_hash,
        "content": text,
        "analysis": {},
        "keywords": [],
        "userId": user_id,
        "collection": body.get("collection")
    }

    await db.documents.insert_one(doc_entry)

    # Launch asynchronous background ingestion with strong task reference
    _spawn_background_task(
        _process_ingestion_job(
            document_id=document_id,
            job_type="text",
            source_data=text,
            meta={
                "filename": "pasted_text",
                "title": title,
                "userId": user_id,
                "sessionId": session_id,
                "collection": body.get("collection"),
                "language": language,
            }
        )
    )

    return {
        "message": "Text upload initiated successfully",
        "jobId": document_id,
        "document": serialize_doc(doc_entry)
    }


@router.get("/{document_id}/status")
async def get_document_status(
    request: Request,
    document_id: str,
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_current_user)
):
    """
    Check processing status and progress of an ingestion job.
    """
    db = get_database()
    if current_user:
        doc = await db.documents.find_one({"documentId": document_id, "userId": current_user["id"]})
    else:
        session_id = get_session_id(request)
        doc = await db.documents.find_one({
            "documentId": document_id,
            "$or": [{"sessionId": session_id}, {"userId": "public"}, {"userId": {"$exists": False}}]
        })

    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    return {
        "documentId": document_id,
        "status": doc.get("status", "processing"),
        "progress": doc.get("progress", 0),
        "stage": doc.get("stage", "queued"),
        "error": doc.get("error"),
        "document": serialize_doc(doc)
    }


@router.post("/{document_id}/analyze")
async def analyze_document_proxy(request: Request, document_id: str):
    db = get_database()
    doc = await db.documents.find_one({"documentId": document_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    
    return {"analysis": doc.get("analysis", {})}


# ---------------------------------------------------------------------------
# Report generation endpoints
# ---------------------------------------------------------------------------

REPORT_LANGUAGE_DIRECTIVES: dict = {
    "Spanish": (
        "CRITICAL: Write the ENTIRE research report in natural academic Spanish (Español), including section headings. "
        "Preserve inline [Source N] and [Source N, Page X] citations accurately."
    ),
    "French": (
        "CRITICAL: Write the ENTIRE research report in natural academic French (Français), including section headings. "
        "Preserve inline [Source N] and [Source N, Page X] citations accurately."
    ),
    "German": (
        "CRITICAL: Write the ENTIRE research report in natural academic German (Deutsch), including section headings. "
        "Preserve inline [Source N] and [Source N, Page X] citations accurately."
    ),
    "Hindi": (
        "CRITICAL: Write the ENTIRE research report in natural, accurate academic Hindi (हिंदी, Devanagari script), "
        "including section headings. पूरी शोध रिपोर्ट हिंदी (देवनागरी लिपि) में लिखें। "
        "Preserve inline [Source N] and [Source N, Page X] citations and numbers accurately. Do NOT write the report in English."
    ),
}


def _build_grounded_source_segments(content: str, page_count: int = 1, max_chars: int = 36_000) -> tuple[str, list[dict]]:
    """
    Build numbered, page-annotated source passages across the entire document
    (beginning, middle, and conclusion) so large papers are represented faithfully
    and the LLM can produce verifiable [Source N, Page X] citations.
    """
    text = content.strip()
    total_len = len(text)
    if total_len == 0:
        return "", []

    effective_pages = max(1, int(page_count or 1))
    segment_size = 3000
    max_segments = max(1, max_chars // segment_size)

    # Compute start offsets evenly distributed across the document if longer than max_chars
    if total_len <= max_chars:
        offsets = list(range(0, total_len, segment_size))
    else:
        step = max(segment_size, (total_len - segment_size) // max(1, max_segments - 1))
        offsets = [min(i * step, max(0, total_len - segment_size)) for i in range(max_segments)]
        # Deduplicate while preserving order
        offsets = list(dict.fromkeys(offsets))

    formatted_parts: list[str] = []
    sources_meta: list[dict] = []
    chars_per_page = total_len / effective_pages

    for idx, start in enumerate(offsets, start=1):
        excerpt = text[start : start + segment_size].strip()
        if not excerpt:
            continue
        est_page = max(1, min(effective_pages, int(start / chars_per_page) + 1))
        formatted_parts.append(f"[Source {idx} | Page {est_page}]\n{excerpt}")
        sources_meta.append({
            "index": idx,
            "pageNumber": est_page,
            "charStart": start,
            "snippet": excerpt[:220] + ("..." if len(excerpt) > 220 else ""),
        })

    return "\n\n---\n\n".join(formatted_parts), sources_meta


def _build_report_prompt(
    content: str,
    title: str,
    language: str = "English (US)",
    page_count: int = 1,
) -> tuple[str, list[dict]]:
    from ..pipelines.ml_chat import normalize_language
    normalized_lang = normalize_language(language)
    lang_note = REPORT_LANGUAGE_DIRECTIVES.get(normalized_lang, "")
    lang_block = f"\n\nLanguage instruction: {lang_note}\n" if lang_note else ""

    grounded_context, sources_meta = _build_grounded_source_segments(content, page_count=page_count)
    prompt = f"""You are an expert academic research analyst. Generate a comprehensive, well-structured, source-grounded research report for the document below.{lang_block}

Document Title: {title}

Source Passages (use these exact [Source N, Page X] markers for inline citations):
{grounded_context}

Produce a structured report with ALL of the following sections (use Markdown ## headers):
## Executive Summary
## Research Objectives
## Key Findings
## Methodology & Approach
## Evidence & Source Analysis
## Conclusions
## Limitations & Future Work
## References & Source Citations

Requirements:
- Ground EVERY claim strictly in the provided source passages above. Do NOT hallucinate facts, metrics, or external citations not present in the document.
- Cite inline using [Source N, Page X] (or [Source N]) throughout Executive Summary, Key Findings, Methodology & Approach, and Evidence & Source Analysis.
- If a section's information is not explicitly stated in the source passages, explicitly state that it is not specified in the provided document.
- Each section must be substantive (3–6 sentences or clear bullet points).
- In "## References & Source Citations", list each cited [Source N, Page X] and briefly summarize what evidence was drawn from it.
"""
    return prompt, sources_meta


@router.post("/{document_id}/report")
async def generate_report(
    request: Request,
    document_id: str,
    body: dict = {},
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
):
    """Generate a full structured, source-grounded research report for a document using LLM."""
    db = get_database()
    session_id = get_session_id(request)

    # Fetch the document with ownership check
    if current_user:
        doc = await db.documents.find_one({"documentId": document_id, "userId": current_user["id"]})
    else:
        doc = await db.documents.find_one({
            "documentId": document_id,
            "$or": [{"sessionId": session_id}, {"userId": "public"}, {"userId": {"$exists": False}}],
        })

    if not doc:
        raise HTTPException(status_code=404, detail="Document not found or access denied")

    content = doc.get("content", "")
    if not content or len(content.strip()) < 50:
        raise HTTPException(status_code=422, detail="Document has insufficient content to generate a report")

    title = doc.get("title", "Research Document")
    page_count = doc.get("pageCount") or max(1, round(len(content.split()) / 400))
    language = (body.get("language") or request.headers.get("X-App-Language") or "English (US)").strip()

    prompt, sources_meta = _build_report_prompt(content, title, language=language, page_count=page_count)

    report_text = ""

    try:
        from ..config.settings import settings as _settings
        provider = _settings.LLM_PROVIDER.lower()
    except Exception:
        provider = "groq"

    if provider == "gemini":
        try:
            report_text = await asyncio.to_thread(
                gemini_client.generate_content,
                model=gemini_client.chat_model_name,
                prompt=prompt,
            )
        except Exception as ge:
            logger.warning(f"Gemini report generation failed, falling back to Groq: {ge}")
            try:
                report_text = await groq_client.chat_completion_async(
                    messages=[{"role": "user", "content": prompt}],
                    temperature=0.3,
                )
            except Exception as e:
                logger.error(f"Both providers failed for report: {e}")
                raise HTTPException(status_code=503, detail="Report generation service temporarily unavailable")
    else:
        # Groq first (default, with automatic model resolution)
        try:
            report_text = await groq_client.chat_completion_async(
                messages=[{"role": "user", "content": prompt}],
                temperature=0.3,
            )
        except Exception as e:
            logger.warning(f"Groq report generation failed, falling back to Gemini: {e}")
            try:
                report_text = await asyncio.to_thread(
                    gemini_client.generate_content,
                    model=gemini_client.chat_model_name,
                    prompt=prompt,
                )
            except Exception as ge:
                logger.error(f"Both providers failed for report: {ge}")
                raise HTTPException(status_code=503, detail="Report generation service temporarily unavailable")

    if not report_text or not report_text.strip():
        raise HTTPException(status_code=503, detail="LLM returned an empty report")

    generated_at = datetime.now(timezone.utc).isoformat()
    # Persist report to MongoDB document
    await db.documents.update_one(
        {"documentId": document_id},
        {
            "$set": {
                "report": report_text,
                "reportLanguage": language,
                "reportSources": sources_meta,
                "reportGeneratedAt": generated_at,
            }
        },
    )

    return {
        "report": report_text,
        "documentId": document_id,
        "language": language,
        "sources": sources_meta,
        "reportGeneratedAt": generated_at,
    }


@router.get("/{document_id}/report")
async def get_report(
    request: Request,
    document_id: str,
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
):
    """Return the previously generated report for a document."""
    db = get_database()
    session_id = get_session_id(request)

    if current_user:
        doc = await db.documents.find_one({"documentId": document_id, "userId": current_user["id"]})
    else:
        doc = await db.documents.find_one({
            "documentId": document_id,
            "$or": [{"sessionId": session_id}, {"userId": "public"}, {"userId": {"$exists": False}}],
        })

    if not doc:
        raise HTTPException(status_code=404, detail="Document not found or access denied")

    report = doc.get("report")
    if not report:
        raise HTTPException(status_code=404, detail="No report generated yet. Use POST to generate one.")

    return {
        "report": report,
        "documentId": document_id,
        "language": doc.get("reportLanguage", "English (US)"),
        "sources": doc.get("reportSources", []),
        "reportGeneratedAt": doc.get("reportGeneratedAt"),
    }
