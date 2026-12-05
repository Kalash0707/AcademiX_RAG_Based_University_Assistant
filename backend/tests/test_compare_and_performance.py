"""
Phase 2-5 verification tests:
- Global performance: singleton EmbeddingService, metadata-only GET /api/documents projection, timing header
- Library loading & pagination & duplicate-upload retry prevention
- Compare Documents: success, Hindi language, invalid IDs, unauthorized IDs, insufficient content
- User language preferences persistence (PATCH /api/auth/preferences + unsupported language rejection)
"""
import json
import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from fastapi.testclient import TestClient
from bson import ObjectId

from app.main import app
from app.core.dependencies import get_optional_current_user, get_current_user
from app.services.embedding_service import embedding_service
from app.pipelines import ml_process, ml_search


class FakeCursor:
    def __init__(self, items):
        self._items = list(items)
        self._skip = 0
        self._limit = None

    def sort(self, field, direction=-1):
        self._items.sort(key=lambda d: str(d.get(field, "")), reverse=(direction == -1))
        return self

    def skip(self, n):
        self._skip = n
        return self

    def limit(self, n):
        self._limit = n
        return self

    async def to_list(self, length=1000):
        sliced = self._items[self._skip:]
        cap = self._limit if self._limit is not None else length
        return [dict(d) for d in sliced[:cap]]


class InMemoryCollection:
    def __init__(self, docs=None):
        self.docs = [dict(d) for d in (docs or [])]

    def find(self, query=None, projection=None):
        matched = [dict(d) for d in self.docs if self._matches(d, query or {})]
        if projection:
            excl = {k for k, v in projection.items() if v == 0}
            incl = {k for k, v in projection.items() if v == 1}
            if excl:
                for d in matched:
                    for k in excl:
                        d.pop(k, None)
            elif incl:
                for i, d in enumerate(matched):
                    matched[i] = {k: v for k, v in d.items() if k in incl}
        return FakeCursor(matched)

    async def count_documents(self, query=None):
        return sum(1 for d in self.docs if self._matches(d, query or {}))

    async def find_one(self, query, projection=None):
        for d in self.docs:
            if self._matches(d, query):
                res = dict(d)
                if projection:
                    for k, v in projection.items():
                        if v == 0:
                            res.pop(k, None)
                return res
        return None

    async def insert_one(self, doc):
        self.docs.append(dict(doc))
        return MagicMock(inserted_id=doc.get("_id", ObjectId()))

    async def update_one(self, query, update):
        for d in self.docs:
            if self._matches(d, query):
                if "$set" in update:
                    d.update(update["$set"])
                return MagicMock(modified_count=1)
        return MagicMock(modified_count=0)

    def _matches(self, doc, query):
        for k, v in query.items():
            if k == "$or":
                if not any(self._matches(doc, sub) for sub in v):
                    return False
            elif k == "$and":
                if not all(self._matches(doc, sub) for sub in v):
                    return False
            elif isinstance(v, dict):
                if "$in" in v and doc.get(k) not in v["$in"]:
                    return False
                if "$exists" in v and ((k in doc) != v["$exists"]):
                    return False
                if "$gte" in v and str(doc.get(k, "")) < str(v["$gte"]):
                    return False
                if "$ne" in v and doc.get(k) == v["$ne"]:
                    return False
            else:
                if doc.get(k) != v:
                    return False
        return True


class FakeDB:
    def __init__(self, docs=None, users=None):
        self.documents = InMemoryCollection(docs)
        self.users = InMemoryCollection(users)
        self.chat_history = InMemoryCollection()


# ---------------------------------------------------------------------------
# 1. Singleton EmbeddingService & Metadata-only GET /api/documents
# ---------------------------------------------------------------------------

def test_embedding_service_singleton_shared_across_pipelines():
    assert ml_process.embedding_service is embedding_service
    assert ml_search.embedding_service is embedding_service


def test_documents_list_excludes_heavy_content_and_paginates():
    docs = [
        {
            "documentId": f"doc-{i}",
            "id": f"doc-{i}",
            "userId": "user-1",
            "title": f"Paper {i}",
            "status": "completed" if i % 2 == 0 else "processing",
            "uploadDate": f"2026-11-18T10:0{i}:00+00:00",
            "content": "HUGE_CONTENT_BLOB " * 5000,
            "report": "HUGE_REPORT_BLOB " * 1000,
            "reportSources": [{"index": 1, "snippet": "heavy"}],
            "analysis": {"summary": f"Summary {i}"},
        }
        for i in range(5)
    ]
    fake_db = FakeDB(docs)

    app.dependency_overrides[get_optional_current_user] = lambda: {"id": "user-1", "email": "u1@test.com"}
    try:
        with patch("app.routers.documents.get_database", return_value=fake_db):
            client = TestClient(app)
            resp = client.get("/api/documents?page=1&limit=2")
            assert resp.status_code == 200
            assert "X-Response-Time-Ms" in resp.headers
            body = resp.json()
            assert body["total"] == 5
            assert body["completedCount"] == 3
            assert body["totalPages"] == 3
            assert len(body["documents"]) == 2
            # Must be sorted newest first and exclude heavy blobs
            assert body["documents"][0]["documentId"] == "doc-4"
            for d in body["documents"]:
                assert "content" not in d
                assert "report" not in d
                assert "reportSources" not in d
                assert d["analysis"]["summary"]
    finally:
        app.dependency_overrides.clear()


def test_duplicate_upload_retry_is_deduplicated():
    fake_db = FakeDB()
    spawned = []

    def fake_spawn(coro):
        spawned.append(coro)
        coro.close()
        return MagicMock()

    app.dependency_overrides[get_optional_current_user] = lambda: {"id": "user-dup", "email": "d@test.com"}
    try:
        with patch("app.routers.documents.get_database", return_value=fake_db), \
             patch("app.routers.documents._spawn_background_task", side_effect=fake_spawn):
            client = TestClient(app)
            payload = {"text": "Identical text submitted twice during a retry.", "title": "Retry Doc"}
            r1 = client.post("/api/documents/upload-text", json=payload)
            r2 = client.post("/api/documents/upload-text", json=payload)

            assert r1.status_code == 200
            assert r2.status_code == 200
            assert r2.json().get("deduplicated") is True
            assert r1.json()["jobId"] == r2.json()["jobId"]
            assert len(spawned) == 1
            assert len(fake_db.documents.docs) == 1
    finally:
        app.dependency_overrides.clear()


# ---------------------------------------------------------------------------
# 2. Compare Documents (valid, Hindi, invalid IDs, unauthorized, insufficient)
# ---------------------------------------------------------------------------

def test_compare_documents_validation_ownership_and_grounded_synthesis():
    fake_db = FakeDB([
        {
            "documentId": "doc-a",
            "userId": "user-1",
            "title": "Sparse Attention Study",
            "pageCount": 8,
            "content": "We propose sparse block attention that reduces GPU memory by 45% on long-context scientific benchmarks.",
            "analysis": {"summary": "Sparse block attention reduces memory by 45%."},
        },
        {
            "documentId": "doc-b",
            "userId": "user-1",
            "title": "Linear Transformer Analysis",
            "pageCount": 10,
            "content": "Linear kernel attention achieves O(N) complexity with 2.1x faster inference on 16k-token academic papers.",
            "analysis": {"summary": "Linear attention yields O(N) complexity and 2.1x speedup."},
        },
        {
            "documentId": "doc-empty",
            "userId": "user-1",
            "title": "Empty Draft",
            "content": "Short",
            "analysis": {},
        },
        {
            "documentId": "doc-other-user",
            "userId": "user-2",
            "title": "Secret Paper",
            "content": "Private confidential content belonging strictly to user-2 for isolation testing.",
            "analysis": {"summary": "Private content."},
        },
    ])

    mock_json_resp = json.dumps({
        "summary": "Both studies accelerate long-context transformers [Doc 1, Page 1; Doc 2, Page 1].",
        "overallConclusion": "Sparse attention preserves accuracy while linear attention maximizes speed [Doc 1, Page 1; Doc 2, Page 1].",
        "commonThemes": ["Long-context efficiency [Doc 1, Page 1; Doc 2, Page 1]"],
        "conflictingFindings": ["Doc 1 focuses on memory reduction (45%) whereas Doc 2 emphasizes O(N) throughput (2.1x)."],
        "researchGaps": ["Direct head-to-head benchmark on identical hardware."],
        "novelOpportunities": ["Hybrid sparse-linear attention layers."],
        "features": [{"name": "Methodology", "values": {"doc-a": "Sparse block", "doc-b": "Linear kernel"}}],
        "comparisonTable": [
            {"dimension": "Main Topic", "paperA": "Sparse attention", "paperB": "Linear attention", "comparison": "Both target long-context efficiency."},
            {"dimension": "Research Objectives", "paperA": "Cut memory", "paperB": "O(N) speed", "comparison": "Complementary goals."},
            {"dimension": "Methodology", "paperA": "Block sparsity", "paperB": "Kernelized softmax", "comparison": "Different approximations."},
            {"dimension": "Important Findings", "paperA": "45% less memory", "paperB": "2.1x faster", "comparison": "Strong gains."},
            {"dimension": "Similarities", "paperA": "Long context", "paperB": "Long context", "comparison": "Shared target."},
            {"dimension": "Differences", "paperA": "Memory focus", "paperB": "Latency focus", "comparison": "Trade-off."},
            {"dimension": "Strengths & Limitations", "paperA": "Accurate", "paperB": "Fast", "comparison": "Context-dependent."},
            {"dimension": "Overall Conclusion", "paperA": "Best for memory", "paperB": "Best for speed", "comparison": "Use based on constraint."},
        ],
    })
    mock_groq = AsyncMock(return_value=mock_json_resp)

    app.dependency_overrides[get_optional_current_user] = lambda: {"id": "user-1", "email": "u1@test.com"}
    try:
        with patch("app.routers.documents.get_database", return_value=fake_db), \
             patch("app.routers.documents.groq_client.chat_completion_async", new=mock_groq):
            client = TestClient(app)

            # < 2 documents -> 400
            r_one = client.post("/api/documents/compare", json={"documentIds": ["doc-a"]})
            assert r_one.status_code == 400

            # Invalid document ID -> 404
            r_missing = client.post("/api/documents/compare", json={"documentIds": ["doc-a", "does-not-exist"]})
            assert r_missing.status_code == 404

            # Unauthorized (user-2's) document ID -> 404
            r_unauth = client.post("/api/documents/compare", json={"documentIds": ["doc-a", "doc-other-user"]})
            assert r_unauth.status_code == 404

            # Insufficient content -> 422
            r_insuff = client.post("/api/documents/compare", json={"documentIds": ["doc-a", "doc-empty"]})
            assert r_insuff.status_code == 422

            # Valid comparison in Hindi
            r_ok = client.post(
                "/api/documents/compare",
                json={"documentIds": ["doc-a", "doc-b"], "language": "Hindi"},
            )
            assert r_ok.status_code == 200
            data = r_ok.json()
            assert data["aiGenerated"] is True
            assert data["language"] == "Hindi"
            assert len(data["comparisonTable"]) == 8
            assert data["documents"][0]["title"] == "Sparse Attention Study"
            assert data["documents"][1]["title"] == "Linear Transformer Analysis"

            # Verify Hindi instruction + grounded excerpts were sent to LLM
            sent_prompt = mock_groq.await_args.kwargs["messages"][0]["content"]
            assert "हिंदी" in sent_prompt
            assert "[Doc 1, Page 1]" in sent_prompt
            assert "[Doc 2, Page 1]" in sent_prompt
    finally:
        app.dependency_overrides.clear()


# ---------------------------------------------------------------------------
# 3. Async Compare Jobs, Cross-User Job Isolation, 13-Section Schema & Fallback
# ---------------------------------------------------------------------------

def test_async_compare_job_polling_fallback_and_job_isolation():
    fake_db = FakeDB([
        {
            "documentId": "doc-1",
            "userId": "user-1",
            "title": "Transformer Efficiency",
            "pageCount": 5,
            "content": "Sparse attention lowers GPU memory by 45% across long scientific manuscripts.",
            "analysis": {"summary": "Sparse attention saves 45% memory."},
        },
        {
            "documentId": "doc-2",
            "userId": "user-1",
            "title": "Retrieval Grounding",
            "pageCount": 4,
            "content": "Dense passage retrieval improves citation accuracy by 28% on academic QA.",
            "analysis": {"summary": "Dense retrieval boosts citation accuracy by 28%."},
        },
        {
            "documentId": "doc-3",
            "userId": "user-1",
            "title": "Multilingual Evaluation",
            "pageCount": 6,
            "content": "Cross-lingual prompting enables Devanagari Hindi scientific summarization with 92% fidelity.",
            "analysis": {"summary": "Cross-lingual prompting enables Hindi summaries."},
        },
    ])

    gemini_json = json.dumps({
        "overview": "All three papers advance academic NLP workflows [Doc 1, Page 1; Doc 2, Page 1; Doc 3, Page 1].",
        "documentSummaries": [
            {"sourceTag": "Doc 1", "documentId": "doc-1", "title": "Transformer Efficiency", "summary": "Reduces memory 45% [Doc 1, Page 1]."},
            {"sourceTag": "Doc 2", "documentId": "doc-2", "title": "Retrieval Grounding", "summary": "Boosts citation accuracy 28% [Doc 2, Page 1]."},
            {"sourceTag": "Doc 3", "documentId": "doc-3", "title": "Multilingual Evaluation", "summary": "92% Hindi fidelity [Doc 3, Page 1]."},
        ],
        "commonTopics": ["Academic NLP [Doc 1, Page 1; Doc 2, Page 1; Doc 3, Page 1]"],
        "similarities": ["Quantitative empirical evaluation across academic corpora."],
        "keyDifferences": ["Focus areas span efficiency, retrieval, and Hindi multilinguality."],
        "objectivesComparison": "Doc 1 targets memory, Doc 2 targets grounding, Doc 3 targets Hindi output.",
        "methodologyComparison": "Sparse attention vs dense retrieval vs cross-lingual prompting.",
        "findingsComparison": "45% memory cut, +28% citation accuracy, 92% Hindi fidelity.",
        "strengthsByDocument": [
            {"sourceTag": "Doc 1", "documentId": "doc-1", "title": "Transformer Efficiency", "strengths": ["45% memory savings"]},
            {"sourceTag": "Doc 2", "documentId": "doc-2", "title": "Retrieval Grounding", "strengths": ["+28% citation accuracy"]},
            {"sourceTag": "Doc 3", "documentId": "doc-3", "title": "Multilingual Evaluation", "strengths": ["92% Hindi fidelity"]},
        ],
        "limitationsByDocument": [
            {"sourceTag": "Doc 1", "documentId": "doc-1", "title": "Transformer Efficiency", "limitations": ["No multilingual evaluation"]},
            {"sourceTag": "Doc 2", "documentId": "doc-2", "title": "Retrieval Grounding", "limitations": ["Single-domain QA"]},
            {"sourceTag": "Doc 3", "documentId": "doc-3", "title": "Multilingual Evaluation", "limitations": ["Limited to Hindi"]},
        ],
        "overallAnalysis": "Together, these methods form a fast, grounded, multilingual research pipeline.",
        "finalConclusion": "Combining all three yields efficient, cited Hindi and English synthesis.",
        "sourceReferences": [
            {"sourceTag": "Doc 1", "documentId": "doc-1", "title": "Transformer Efficiency", "citationNote": "Page 1"},
            {"sourceTag": "Doc 2", "documentId": "doc-2", "title": "Retrieval Grounding", "citationNote": "Page 1"},
            {"sourceTag": "Doc 3", "documentId": "doc-3", "title": "Multilingual Evaluation", "citationNote": "Page 1"},
        ],
        "comparisonTable": [
            {
                "dimension": "Main Topic",
                "values": {"Doc 1": "Sparse attention", "Doc 2": "Dense retrieval", "Doc 3": "Hindi NLP"},
                "paperA": "Sparse attention",
                "paperB": "Dense retrieval",
                "comparison": "Complementary components.",
            }
        ],
    })

    # Simulate temporary Groq failure -> must automatically fall back to Gemini!
    mock_groq_fail = AsyncMock(side_effect=RuntimeError("429 rate_limit_exceeded"))
    mock_gemini_ok = MagicMock(return_value=gemini_json)

    app.dependency_overrides[get_optional_current_user] = lambda: {"id": "user-1", "email": "u1@test.com"}
    try:
        with patch("app.routers.documents.get_database", return_value=fake_db), \
             patch("app.routers.documents.groq_client.chat_completion_async", new=mock_groq_fail), \
             patch("app.routers.documents.gemini_client.generate_content", new=mock_gemini_ok):
            client = TestClient(app)

            # Verify AcademiX branding on root & health
            assert "AcademiX" in client.get("/").json()["message"]
            assert "AcademiX" in client.get("/health").json()["service"]

            # Start async comparison of 3 documents
            r_start = client.post(
                "/api/documents/compare/start",
                json={"documentIds": ["doc-1", "doc-2", "doc-3"], "language": "English (US)"},
            )
            assert r_start.status_code == 200
            job_id = r_start.json()["jobId"]

            # Poll until completed
            import time
            final_status = None
            for _ in range(30):
                rs = client.get(f"/api/documents/compare/status/{job_id}")
                assert rs.status_code == 200
                final_status = rs.json()
                if final_status["status"] in ("completed", "error"):
                    break
                time.sleep(0.05)

            assert final_status["status"] == "completed"
            res = final_status["result"]
            assert res["aiGenerated"] is True
            assert res["provider"].startswith("gemini:")
            assert len(res["documentSummaries"]) == 3
            assert len(res["strengthsByDocument"]) == 3
            assert len(res["limitationsByDocument"]) == 3
            assert len(res["sourceReferences"]) == 3
            assert res["finalConclusion"]

            # Verify user-2 CANNOT poll user-1's comparison job
            app.dependency_overrides[get_optional_current_user] = lambda: {"id": "user-2", "email": "u2@test.com"}
            r_other = client.get(f"/api/documents/compare/status/{job_id}")
            assert r_other.status_code == 404
    finally:
        app.dependency_overrides.clear()


# ---------------------------------------------------------------------------
# 4. Per-user Language Preferences Persistence
# ---------------------------------------------------------------------------

def test_user_language_preference_persistence_and_validation():
    uid = ObjectId()
    fake_db = FakeDB(
        users=[{"_id": uid, "fullName": "Priya", "email": "priya@test.com", "language": "English (US)"}]
    )

    app.dependency_overrides[get_current_user] = lambda: {
        "id": str(uid),
        "fullName": "Priya",
        "email": "priya@test.com",
        "language": "English (US)",
        "createdAt": "2026-11-18T00:00:00",
    }
    try:
        with patch("app.routers.auth.get_database", return_value=fake_db):
            client = TestClient(app)

            # Unsupported language -> 400
            r_bad = client.patch("/api/auth/preferences", json={"language": "Klingon"})
            assert r_bad.status_code == 400

            # Valid alias "hi" -> normalized & persisted as "Hindi"
            r_hi = client.patch("/api/auth/preferences", json={"language": "hi"})
            assert r_hi.status_code == 200
            assert r_hi.json()["language"] == "Hindi"
            assert fake_db.users.docs[0]["language"] == "Hindi"
    finally:
        app.dependency_overrides.clear()
