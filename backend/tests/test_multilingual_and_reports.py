"""
Stage 2 & Stage 3 verification tests:
- End-to-end multilingual prompt construction & header/body propagation (including Hindi)
- Structured source-grounded research report generation, persistence, citations, and ownership isolation
"""
import json
import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from fastapi.testclient import TestClient

from app.main import app
from app.core.dependencies import get_optional_current_user
from app.pipelines.ml_chat import _build_prompt, normalize_language
from app.pipelines.ml_analyze import _build_analysis_prompt
from app.routers.documents import _build_grounded_source_segments, _build_report_prompt


class FakeCursor:
    def __init__(self, items):
        self._items = items

    async def to_list(self, length=1000):
        return list(self._items[:length])


class InMemoryCollection:
    def __init__(self, docs=None):
        self.docs = list(docs or [])

    def find(self, query):
        matched = [dict(d) for d in self.docs if self._matches(d, query)]
        return FakeCursor(matched)

    async def find_one(self, query):
        for d in self.docs:
            if self._matches(d, query):
                return dict(d)
        return None

    async def insert_one(self, doc):
        self.docs.append(dict(doc))
        return MagicMock(inserted_id="fake_id")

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
            elif isinstance(v, dict):
                if "$in" in v:
                    if doc.get(k) not in v["$in"]:
                        return False
                if "$exists" in v:
                    if (k in doc) != v["$exists"]:
                        return False
            else:
                if doc.get(k) != v:
                    return False
        return True


class FakeDB:
    def __init__(self, docs=None):
        self.documents = InMemoryCollection(docs)
        self.chat_history = InMemoryCollection()


# ---------------------------------------------------------------------------
# Stage 2: Multilingual prompt & router propagation tests
# ---------------------------------------------------------------------------

def test_multilingual_chat_prompt_directives_including_hindi():
    assert normalize_language("hi") == "Hindi"
    assert normalize_language("Hindi") == "Hindi"
    assert normalize_language("es") == "Spanish"
    assert normalize_language(None) == "English (US)"

    hindi_prompt = _build_prompt("Summarize findings", "[Source 1 | Page 1]\nSample text", language="Hindi")
    assert "Hindi" in hindi_prompt
    assert "देवनागरी" in hindi_prompt
    assert "[Source N]" in hindi_prompt

    spanish_prompt = _build_prompt("Resume los hallazgos", "[Source 1]\nSample", language="Spanish")
    assert "Spanish" in spanish_prompt

    english_prompt = _build_prompt("Summarize", "[Source 1]\nSample", language="English (US)")
    assert "CRITICAL INSTRUCTION" not in english_prompt


def test_analysis_prompt_supports_hindi_with_english_json_keys():
    prompt = _build_analysis_prompt("Sample academic text about neural networks.", title="NN Study", language="Hindi")
    assert "Hindi" in prompt
    assert "keeping all JSON property keys strictly in English" in prompt


def test_chat_endpoints_propagate_language_header_and_body():
    fake_db = FakeDB([
        {"documentId": "doc-1", "userId": "user-1", "title": "Paper 1"},
    ])

    captured_calls = []

    async def fake_chat_pipeline(message, user_id="", document_ids=None, language="English (US)"):
        captured_calls.append({"endpoint": "sync", "language": language, "user_id": user_id})
        return {"answer": "यह एक हिंदी उत्तर है [Source 1]।", "sources": [{"index": 1, "documentId": "doc-1"}]}

    async def fake_chat_stream_pipeline(message, user_id="", document_ids=None, language="English (US)"):
        captured_calls.append({"endpoint": "stream", "language": language, "user_id": user_id})
        yield f"data: {json.dumps({'chunk': 'हिंदी स्ट्रीम उत्तर [Source 1]'}, ensure_ascii=False)}\n\n"
        yield f"data: {json.dumps({'done': True, 'citations': []}, ensure_ascii=False)}\n\n"
        yield "data: [DONE]\n\n"

    app.dependency_overrides[get_optional_current_user] = lambda: {"id": "user-1", "email": "u1@example.com"}
    try:
        with patch("app.routers.chat.get_database", return_value=fake_db), \
             patch("app.routers.chat.chat_pipeline", side_effect=fake_chat_pipeline), \
             patch("app.routers.chat.chat_stream_pipeline", side_effect=fake_chat_stream_pipeline):
            client = TestClient(app)

            # 1. POST /api/chat with X-App-Language header
            r1 = client.post(
                "/api/chat",
                json={"query": "What are the findings?"},
                headers={"X-App-Language": "Hindi"},
            )
            assert r1.status_code == 200
            assert "हिंदी" in r1.json()["message"]["content"]

            # 2. POST /api/chat/query with language in body
            r2 = client.post(
                "/api/chat/query",
                json={"query": "Key methods?", "document_id": "doc-1", "language": "French"},
            )
            assert r2.status_code == 200

            # 3. POST /api/chat/stream with X-App-Language header
            r3 = client.post(
                "/api/chat/stream",
                json={"query": "Explain conclusions"},
                headers={"X-App-Language": "Hindi"},
            )
            assert r3.status_code == 200
            assert "हिंदी स्ट्रीम उत्तर" in r3.text
    finally:
        app.dependency_overrides.clear()

    assert captured_calls[0] == {"endpoint": "sync", "language": "Hindi", "user_id": "user-1"}
    assert captured_calls[1] == {"endpoint": "sync", "language": "French", "user_id": "user-1"}
    assert captured_calls[2] == {"endpoint": "stream", "language": "Hindi", "user_id": "user-1"}


# ---------------------------------------------------------------------------
# Stage 3: Source-grounded research report generation & ownership tests
# ---------------------------------------------------------------------------

def test_grounded_source_segments_cover_large_document_end_to_end():
    beginning = "BEGINNING_ABSTRACT " + ("A" * 20000)
    middle = " MIDDLE_METHODOLOGY " + ("B" * 20000)
    ending = ("C" * 3500) + " FINAL_CONCLUSIONS " + ("C" * 1500)
    large_doc = beginning + middle + ending

    grounded_text, sources = _build_grounded_source_segments(large_doc, page_count=15, max_chars=18_000)
    assert len(sources) >= 4
    assert "[Source 1 | Page 1]" in grounded_text
    assert "BEGINNING_ABSTRACT" in grounded_text
    assert "FINAL_CONCLUSIONS" in grounded_text
    assert sources[-1]["pageNumber"] >= 10

    prompt, _ = _build_report_prompt(large_doc, "Large Paper", language="Hindi", page_count=15)
    assert "## References & Source Citations" in prompt
    assert "[Source N, Page X]" in prompt
    assert "हिंदी" in prompt


def test_report_generation_persistence_hindi_and_ownership_isolation():
    fake_db = FakeDB([
        {
            "documentId": "doc-own-1",
            "userId": "user-A",
            "title": "Transformer Efficiency Study",
            "pageCount": 6,
            "content": (
                "Abstract: We introduce sparse attention mechanisms that reduce transformer memory consumption by 48%. "
                "Methodology: Experiments were conducted on WMT-14 and PG-19 benchmarks across 8 GPUs. "
                "Results: Throughput improved by 1.9x while maintaining BLEU score within 0.2 points of dense baselines. "
                "Conclusions: Sparse block attention is effective for long-context scientific document analysis."
            ),
        },
        {
            "documentId": "doc-short",
            "userId": "user-A",
            "title": "Tiny Doc",
            "content": "Too short.",
        },
    ])

    sample_hindi_report = (
        "## कार्यकारी सारांश\n"
        "यह अध्ययन स्पार्स अटेंशन तंत्र का मूल्यांकन करता है जो मेमोरी उपयोग को 48% कम करता है [Source 1, Page 1]।\n\n"
        "## संदर्भ और स्रोत उद्धरण\n"
        "- [Source 1, Page 1]: मेमोरी बचत और थ्रूपुट परिणाम।"
    )

    mock_groq_chat = AsyncMock(return_value=sample_hindi_report)

    # First verify user-B CANNOT access user-A's report
    app.dependency_overrides[get_optional_current_user] = lambda: {"id": "user-B", "email": "b@example.com"}
    try:
        with patch("app.routers.documents.get_database", return_value=fake_db):
            client = TestClient(app)
            r_forbidden = client.post("/api/documents/doc-own-1/report", json={})
            assert r_forbidden.status_code == 404
    finally:
        app.dependency_overrides.clear()

    # Now authenticate as user-A
    app.dependency_overrides[get_optional_current_user] = lambda: {"id": "user-A", "email": "a@example.com"}
    try:
        with patch("app.routers.documents.get_database", return_value=fake_db), \
             patch("app.routers.documents.groq_client.chat_completion_async", new=mock_groq_chat):
            client = TestClient(app)

            # GET before generation -> 404
            r_pre = client.get("/api/documents/doc-own-1/report")
            assert r_pre.status_code == 404

            # Short doc -> 422
            r_short = client.post("/api/documents/doc-short/report", json={})
            assert r_short.status_code == 422

            # Generate report with null language in body -> falls back to X-App-Language: Hindi
            r_gen = client.post(
                "/api/documents/doc-own-1/report",
                json={"language": None},
                headers={"X-App-Language": "Hindi"},
            )
            assert r_gen.status_code == 200
            data = r_gen.json()
            assert data["documentId"] == "doc-own-1"
            assert data["language"] == "Hindi"
            assert "[Source 1, Page 1]" in data["report"]
            assert len(data["sources"]) >= 1
            assert data["reportGeneratedAt"]

            # Verify prompt sent to Groq included Hindi directive and source passage
            sent_prompt = mock_groq_chat.await_args.kwargs["messages"][0]["content"]
            assert "हिंदी" in sent_prompt
            assert "[Source 1 | Page 1]" in sent_prompt

            # GET after generation -> returns persisted report
            r_get = client.get("/api/documents/doc-own-1/report")
            assert r_get.status_code == 200
            assert r_get.json()["report"] == sample_hindi_report
            assert r_get.json()["language"] == "Hindi"
    finally:
        app.dependency_overrides.clear()
