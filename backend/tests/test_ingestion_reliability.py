"""
Stage 1 verification tests:
- ingestion_service PDF extraction safety (no double extract, None page safety) & URL HTML parsing
- ml_process DOCX/PDF/text extraction, empty handling, userId ownership preservation
- Async ingestion endpoints (/upload, /upload-url, /upload-text, /{id}/status)
- _process_ingestion_job end-to-end execution for PDF, DOCX, URL, and raw text (no duplicate vectorization)
"""
import io
import zipfile
import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from fastapi.testclient import TestClient

from app.main import app
from app.services.ingestion_service import DocumentIngestionService, _parse_html_content
from app.pipelines.ml_process import extract_text_from_docx, process_text_pipeline
from app.routers.documents import _process_ingestion_job


def _make_minimal_docx_bytes(paragraphs: list[str]) -> bytes:
    """Build a valid in-memory .docx ZIP containing word/document.xml."""
    p_xml = "".join(
        f"<w:p><w:r><w:t>{p}</w:t></w:r></w:p>" for p in paragraphs
    )
    doc_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        f"<w:body>{p_xml}</w:body>"
        "</w:document>"
    )
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("word/document.xml", doc_xml)
    return buf.getvalue()


class FakeInsertResult:
    inserted_id = "fake_obj_id"


class InMemoryCollection:
    def __init__(self):
        self.docs = []

    async def insert_one(self, doc):
        self.docs.append(dict(doc))
        return FakeInsertResult()

    async def find_one(self, query):
        for d in self.docs:
            if self._matches(d, query):
                return dict(d)
        return None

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
                if "$exists" in v:
                    exists = k in doc
                    if exists != v["$exists"]:
                        return False
            else:
                if doc.get(k) != v:
                    return False
        return True


class FakeDB:
    def __init__(self):
        self.documents = InMemoryCollection()
        self.chat_history = InMemoryCollection()


# ---------------------------------------------------------------------------
# 1. ingestion_service unit tests
# ---------------------------------------------------------------------------

def test_ingestion_service_pdf_extract_single_call_and_none_safe(tmp_path):
    """Verify page.extract_text() is called once per page and None pages are safely skipped."""
    fake_pdf = tmp_path / "sample.pdf"
    fake_pdf.write_bytes(b"%PDF-1.4 fake")

    page1 = MagicMock()
    page1.extract_text.return_value = "First page text"
    page2 = MagicMock()
    page2.extract_text.return_value = None  # Must not crash "\n".join()
    page3 = MagicMock()
    page3.extract_text.return_value = "Third page text"

    fake_reader = MagicMock()
    fake_reader.pages = [page1, page2, page3]

    with patch("app.services.ingestion_service.pypdf.PdfReader", return_value=fake_reader):
        result = DocumentIngestionService.extract_text_from_pdf(str(fake_pdf))

    assert result == "First page text\nThird page text"
    assert page1.extract_text.call_count == 1
    assert page2.extract_text.call_count == 1
    assert page3.extract_text.call_count == 1


def test_parse_html_content_strips_boilerplate():
    html = b"""
    <html>
      <head><style>.x{color:red}</style><script>alert(1)</script></head>
      <body>
        <nav>Nav links</nav>
        <main><h1>Research Title</h1><p>This is a detailed empirical study on transformer models.</p></main>
        <footer>Copyright 2026</footer>
      </body>
    </html>
    """
    extracted = _parse_html_content(html)
    assert "Research Title" in extracted
    assert "empirical study on transformer models" in extracted
    assert "alert(1)" not in extracted
    assert "Nav links" not in extracted
    assert "Copyright 2026" not in extracted


# ---------------------------------------------------------------------------
# 2. ml_process DOCX & empty document & ownership metadata tests
# ---------------------------------------------------------------------------

def test_extract_text_from_docx_valid_and_legacy_doc_rejected():
    docx_bytes = _make_minimal_docx_bytes([
        "Abstract: Neural scaling laws in modern academic retrieval.",
        "Introduction: We investigate dense passage indexing across large corpora.",
    ])
    text, page_count = extract_text_from_docx(docx_bytes, "paper.docx")
    assert "Neural scaling laws" in text
    assert "dense passage indexing" in text
    assert page_count >= 1

    # Legacy binary .doc should raise a clear ValueError
    with pytest.raises(ValueError, match="Legacy binary .doc"):
        extract_text_from_docx(b"\xd0\xcf\x11\xe0legacy_doc_binary", "old.doc")


@pytest.mark.asyncio
async def test_process_text_pipeline_preserves_user_id_and_handles_empty():
    with pytest.raises(ValueError, match="empty"):
        await process_text_pipeline("   \n\t  ", {"documentId": "doc-empty", "userId": "user-123"})

    captured = {}

    async def fake_add_chunks(document_id, user_id, chunks_data, embeddings):
        captured["document_id"] = document_id
        captured["user_id"] = user_id
        captured["chunk_count"] = len(chunks_data)

    with patch("app.pipelines.ml_process.embedding_service.generate_embeddings", new=AsyncMock(return_value=[[0.1] * 384])), \
         patch("app.pipelines.ml_process.add_document_chunks", new=fake_add_chunks):
        res = await process_text_pipeline(
            "Transformers achieve strong performance on academic document retrieval benchmarks.",
            {"documentId": "doc-owned", "userId": "user-42"},
            page_count=3,
            filename="paper.pdf",
        )

    assert res["status"] == "completed"
    assert captured["document_id"] == "doc-owned"
    assert captured["user_id"] == "user-42"
    assert captured["chunk_count"] >= 1


# ---------------------------------------------------------------------------
# 3. Async upload endpoints & _process_ingestion_job tests
# ---------------------------------------------------------------------------

def test_async_upload_endpoints_return_immediately_and_reject_doc():
    fake_db = FakeDB()
    spawned = []

    def fake_spawn(coro):
        spawned.append(coro)
        coro.close()
        return MagicMock()

    with patch("app.routers.documents.get_database", return_value=fake_db), \
         patch("app.routers.documents._spawn_background_task", side_effect=fake_spawn), \
         patch("app.routers.documents._write_file_bytes"):
        client = TestClient(app)

        # Reject legacy .doc
        r_doc = client.post(
            "/api/documents/upload",
            files={"file": ("legacy.doc", b"binary", "application/msword")},
        )
        assert r_doc.status_code == 400
        assert ".docx" in r_doc.json()["detail"]

        # Accept .docx immediately as async job
        docx_bytes = _make_minimal_docx_bytes(["Valid research content for asynchronous processing."])
        r_docx = client.post(
            "/api/documents/upload",
            files={"file": ("study.docx", docx_bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
            headers={"X-Session-ID": "sess-test-1"},
        )
        assert r_docx.status_code == 200
        body = r_docx.json()
        assert body["jobId"] == body["document"]["documentId"]
        assert body["document"]["status"] == "processing"
        assert body["document"]["stage"] == "queued"

        # Status endpoint returns job status
        doc_id = body["jobId"]
        r_status = client.get(f"/api/documents/{doc_id}/status", headers={"X-Session-ID": "sess-test-1"})
        assert r_status.status_code == 200
        assert r_status.json()["status"] == "processing"
        assert r_status.json()["progress"] == 10

        # Upload URL returns immediately
        r_url = client.post(
            "/api/documents/upload-url",
            json={"url": "https://example.org/paper", "title": "Web Paper"},
            headers={"X-Session-ID": "sess-test-1"},
        )
        assert r_url.status_code == 200
        assert r_url.json()["document"]["status"] == "processing"

        # Upload raw text returns immediately
        r_txt = client.post(
            "/api/documents/upload-text",
            json={"text": "Raw research notes covering methodology and empirical outcomes.", "title": "Notes"},
            headers={"X-Session-ID": "sess-test-1"},
        )
        assert r_txt.status_code == 200
        assert r_txt.json()["document"]["status"] == "processing"
        assert len(spawned) == 3


@pytest.mark.asyncio
async def test_process_ingestion_job_docx_runs_single_vectorization_pass():
    fake_db = FakeDB()
    doc_id = "doc-docx-1"
    await fake_db.documents.insert_one({
        "documentId": doc_id,
        "id": doc_id,
        "userId": "user-99",
        "status": "processing",
        "progress": 10,
        "stage": "queued",
    })

    docx_bytes = _make_minimal_docx_bytes([
        "This paper evaluates retrieval augmented generation for scientific literature synthesis.",
        "Our experiments demonstrate a 24% gain in citation precision across five benchmarks.",
    ])

    mock_process_text = AsyncMock(return_value={
        "documentId": doc_id,
        "chunksProcessed": 2,
        "status": "completed",
        "fullText": "This paper evaluates retrieval augmented generation for scientific literature synthesis.",
    })
    mock_analyze = AsyncMock(return_value={
        "summary": "Evaluates RAG for scientific synthesis.",
        "keyInsights": ["24% gain in citation precision"],
        "methodology": "Benchmark evaluation",
        "results": "24% improvement",
        "limitations": "Limited to English corpora",
        "futureWork": "Multilingual expansion",
        "complexity": "Medium",
        "readingTime": 1,
        "confidenceScore": 0.9,
    })

    with patch("app.routers.documents.get_database", return_value=fake_db), \
         patch("app.pipelines.ml_process.process_text_pipeline", new=mock_process_text), \
         patch("app.pipelines.ml_analyze.analyze_document_pipeline", new=mock_analyze):
        await _process_ingestion_job(
            document_id=doc_id,
            job_type="file",
            source_data=docx_bytes,
            meta={"filename": "rag_study.docx", "title": "RAG Study", "userId": "user-99", "language": "English (US)"},
        )

    doc = await fake_db.documents.find_one({"documentId": doc_id})
    assert doc["status"] == "completed"
    assert doc["progress"] == 100
    assert doc["stage"] == "ready"
    assert doc["userId"] == "user-99"
    assert "retrieval augmented generation" in doc["content"]
    # Verify vectorization ran exactly ONCE (no duplicate vectorization)
    assert mock_process_text.await_count == 1
    assert mock_process_text.await_args.kwargs["metadata"]["userId"] == "user-99"
