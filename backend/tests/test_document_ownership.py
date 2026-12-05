import pytest
from unittest.mock import AsyncMock, patch, MagicMock
from bson import ObjectId
from datetime import datetime, timezone, timedelta

from app.core.security import create_access_token


class MockDocumentsCollection:
    def __init__(self):
        self.docs = []

    async def insert_one(self, doc):
        d = doc.copy()
        if "_id" not in d:
            d["_id"] = ObjectId()
        self.docs.append(d)
        res = MagicMock()
        res.inserted_id = d["_id"]
        return res

    def _matches_query(self, d, query):
        if not query:
            return True
        for k, v in query.items():
            if k == "$or":
                or_match = False
                for sub in v:
                    sub_match = True
                    for sk, sv in sub.items():
                        if isinstance(sv, dict) and "$exists" in sv:
                            exists = sk in d
                            if exists != sv["$exists"]:
                                sub_match = False
                        elif d.get(sk) != sv:
                            sub_match = False
                    if sub_match:
                        or_match = True
                        break
                if not or_match:
                    return False
            elif isinstance(v, dict):
                if "$lt" in v:
                    val = d.get(k)
                    if val is None or not (val < v["$lt"]):
                        return False
                if "$ne" in v:
                    if d.get(k) == v["$ne"]:
                        return False
                if "$in" in v:
                    if d.get(k) not in v["$in"]:
                        return False
                if "$exists" in v:
                    exists = k in d
                    if exists != v["$exists"]:
                        return False
            elif d.get(k) != v:
                return False
        return True

    async def find_one(self, query):
        for d in self.docs:
            if self._matches_query(d, query):
                return d
        return None

    def find(self, query=None):
        matched = [d for d in self.docs if self._matches_query(d, query)]
        cursor = MagicMock()
        cursor.skip.return_value = cursor
        cursor.limit.return_value = cursor
        cursor.sort.return_value = cursor
        cursor.to_list = AsyncMock(return_value=matched)
        return cursor

    async def count_documents(self, query=None):
        cursor = self.find(query)
        res = await cursor.to_list(1000)
        return len(res)

    async def delete_one(self, query):
        doc = await self.find_one(query)
        res = MagicMock()
        if doc and doc in self.docs:
            self.docs.remove(doc)
            res.deleted_count = 1
        else:
            res.deleted_count = 0
        return res

    async def delete_many(self, query):
        matching = [d for d in list(self.docs) if self._matches_query(d, query)]
        res = MagicMock()
        res.deleted_count = len(matching)
        for m in matching:
            if m in self.docs:
                self.docs.remove(m)
        return res


class MockChatHistoryCollection:
    def __init__(self):
        self.chats = []

    async def insert_one(self, chat_doc):
        c = chat_doc.copy()
        if "_id" not in c:
            c["_id"] = ObjectId()
        self.chats.append(c)
        res = MagicMock()
        res.inserted_id = c["_id"]
        return res

    def find(self, query=None):
        query = query or {}
        matched = []
        for c in self.chats:
            match = True
            for k, v in query.items():
                if k == "$or":
                    or_match = any(c.get(sk) == sv for sub in v for sk, sv in sub.items())
                    if not or_match:
                        match = False
                        break
                elif c.get(k) != v:
                    match = False
                    break
            if match:
                matched.append(c)
        cursor = MagicMock()
        cursor.sort.return_value = cursor
        cursor.to_list = AsyncMock(return_value=matched)
        return cursor

    async def delete_many(self, query):
        res = MagicMock()
        res.deleted_count = 0
        return res


@pytest.fixture
def mock_system_db():
    mock_docs = MockDocumentsCollection()
    mock_chats = MockChatHistoryCollection()
    mock_db = MagicMock()
    mock_db.documents = mock_docs
    mock_db.chat_history = mock_chats
    mock_db.chats = mock_chats

    user_a_id = str(ObjectId())
    user_b_id = str(ObjectId())

    users = {
        user_a_id: {"_id": ObjectId(user_a_id), "email": "usera@example.com", "fullName": "User A"},
        user_b_id: {"_id": ObjectId(user_b_id), "email": "userb@example.com", "fullName": "User B"},
    }

    async def mock_user_find_one(q):
        uid = str(q.get("_id"))
        return users.get(uid)

    mock_db.users.find_one = AsyncMock(side_effect=mock_user_find_one)

    with patch("app.routers.documents.get_database", return_value=mock_db), \
         patch("app.routers.chat.get_database", return_value=mock_db), \
         patch("app.routers.search.get_database", return_value=mock_db), \
         patch("app.core.dependencies.get_database", return_value=mock_db), \
         patch("app.services.cleanup.get_database", return_value=mock_db), \
         patch("app.pipelines.ml_process.process_text_pipeline", new_callable=AsyncMock) as m_txt_pipe, \
         patch("app.pipelines.ml_process.process_document_pipeline", new_callable=AsyncMock) as m_doc_pipe, \
         patch("app.pipelines.ml_analyze.analyze_document_pipeline", new_callable=AsyncMock) as m_ana_pipe:

        m_txt_pipe.return_value = {"fullText": "Processed text", "chunksProcessed": 1}
        m_doc_pipe.return_value = {"fullText": "Processed pdf text", "chunksProcessed": 1}
        m_ana_pipe.return_value = {"summary": "Mocked analysis", "keyInsights": []}

        yield {
            "db": mock_db,
            "docs": mock_docs,
            "chats": mock_chats,
            "user_a_id": user_a_id,
            "user_b_id": user_b_id,
            "token_a": create_access_token({"sub": user_a_id, "email": "usera@example.com"}),
            "token_b": create_access_token({"sub": user_b_id, "email": "userb@example.com"}),
        }


def test_upload_text_authenticated_user_id(client, mock_system_db):
    token_a = mock_system_db["token_a"]
    user_a_id = mock_system_db["user_a_id"]

    response = client.post(
        "/api/documents/upload-text",
        json={"text": "Research paper content on artificial intelligence.", "title": "AI Paper"},
        headers={"Authorization": f"Bearer {token_a}"}
    )
    assert response.status_code == 200
    doc = response.json()["document"]
    assert doc["userId"] == user_a_id
    assert doc["userId"] != "public"


def test_upload_text_guest_user_id(client, mock_system_db):
    response = client.post(
        "/api/documents/upload-text",
        json={"text": "Guest paper content.", "title": "Guest Paper"},
        headers={"X-Session-ID": "guest_session_123"}
    )
    assert response.status_code == 200
    doc = response.json()["document"]
    assert doc["userId"] == "public"


def test_document_listing_user_isolation(client, mock_system_db):
    token_a = mock_system_db["token_a"]
    token_b = mock_system_db["token_b"]
    user_a_id = mock_system_db["user_a_id"]
    user_b_id = mock_system_db["user_b_id"]

    # User A uploads a doc
    res_a = client.post(
        "/api/documents/upload-text",
        json={"text": "User A private study.", "title": "Doc A"},
        headers={"Authorization": f"Bearer {token_a}"}
    )
    doc_a_id = res_a.json()["document"]["documentId"]

    # User B uploads a doc
    res_b = client.post(
        "/api/documents/upload-text",
        json={"text": "User B private study.", "title": "Doc B"},
        headers={"Authorization": f"Bearer {token_b}"}
    )
    doc_b_id = res_b.json()["document"]["documentId"]

    # User A requests their documents
    list_a = client.get("/api/documents", headers={"Authorization": f"Bearer {token_a}"}).json()
    doc_ids_a = [d["documentId"] for d in list_a["documents"]]
    assert doc_a_id in doc_ids_a
    assert doc_b_id not in doc_ids_a

    # User B requests their documents
    list_b = client.get("/api/documents", headers={"Authorization": f"Bearer {token_b}"}).json()
    doc_ids_b = [d["documentId"] for d in list_b["documents"]]
    assert doc_b_id in doc_ids_b
    assert doc_a_id not in doc_ids_b


def test_unauthorized_document_access_and_delete(client, mock_system_db):
    token_a = mock_system_db["token_a"]
    token_b = mock_system_db["token_b"]

    # User A uploads a document
    res_a = client.post(
        "/api/documents/upload-text",
        json={"text": "Sensitive research.", "title": "Secret Doc"},
        headers={"Authorization": f"Bearer {token_a}"}
    )
    doc_a_id = res_a.json()["document"]["documentId"]

    # User B attempts to view User A's document -> 404 access denied
    view_b = client.get(f"/api/documents/{doc_a_id}/view", headers={"Authorization": f"Bearer {token_b}"})
    assert view_b.status_code == 404

    # User B attempts to delete User A's document -> 404 access denied
    del_b = client.delete(f"/api/documents/{doc_a_id}", headers={"Authorization": f"Bearer {token_b}"})
    assert del_b.status_code == 404

    # User A can view and delete their own document
    view_a = client.get(f"/api/documents/{doc_a_id}/view", headers={"Authorization": f"Bearer {token_a}"})
    assert view_a.status_code == 200

    del_a = client.delete(f"/api/documents/{doc_a_id}", headers={"Authorization": f"Bearer {token_a}"})
    assert del_a.status_code == 200


def test_chat_ownership_and_history(client, mock_system_db):
    token_a = mock_system_db["token_a"]
    user_a_id = mock_system_db["user_a_id"]

    # User A uploads doc
    res_a = client.post(
        "/api/documents/upload-text",
        json={"text": "Medical research paper.", "title": "Med Paper"},
        headers={"Authorization": f"Bearer {token_a}"}
    )
    doc_a_id = res_a.json()["document"]["documentId"]

    # Chat with doc
    with patch("app.routers.chat.chat_pipeline", new_callable=AsyncMock) as mock_pipe:
        mock_pipe.return_value = {"answer": "AI diagnosis response", "sources": []}
        chat_res = client.post(
            "/api/chat/query",
            json={"query": "What is the diagnosis?", "document_id": doc_a_id},
            headers={"Authorization": f"Bearer {token_a}"}
        )
        assert chat_res.status_code == 200

    # Verify history was saved with user_a_id
    chats = mock_system_db["chats"].chats
    assert len(chats) >= 1
    last_chat = chats[-1]
    assert last_chat["user_id"] == user_a_id
    assert last_chat["query"] == "What is the diagnosis?"


@pytest.mark.asyncio
async def test_cleanup_preserves_authenticated_documents(mock_system_db):
    from app.services.cleanup import cleanup_stale_documents

    docs_col = mock_system_db["docs"]
    user_a_id = mock_system_db["user_a_id"]

    stale_time = (datetime.now(timezone.utc) - timedelta(hours=5)).isoformat()

    # Authenticated user document (stale)
    await docs_col.insert_one({
        "documentId": "auth_doc_1",
        "title": "Auth User Doc",
        "userId": user_a_id,
        "sessionId": "sess_123",
        "uploadDate": stale_time
    })

    # Guest user document (stale)
    await docs_col.insert_one({
        "documentId": "guest_doc_1",
        "title": "Guest Doc",
        "userId": "public",
        "sessionId": "sess_456",
        "uploadDate": stale_time
    })

    # Run cleanup
    await cleanup_stale_documents(max_age_hours=2)

    # Verify: Authenticated document MUST still exist!
    auth_doc = await docs_col.find_one({"documentId": "auth_doc_1"})
    assert auth_doc is not None
    assert auth_doc["userId"] == user_a_id

    # Verify: Guest document was cleaned up
    guest_doc = await docs_col.find_one({"documentId": "guest_doc_1"})
    assert guest_doc is None


def test_search_user_isolation(client, mock_system_db):
    token_a = mock_system_db["token_a"]
    token_b = mock_system_db["token_b"]

    # User A uploads doc
    res_a = client.post(
        "/api/documents/upload-text",
        json={"text": "Astrophysics study on black holes.", "title": "Black Holes"},
        headers={"Authorization": f"Bearer {token_a}"}
    )
    doc_a_id = res_a.json()["document"]["documentId"]

    # Search as User B -> should NOT access User A's document
    with patch("app.routers.search.search_pipeline", new_callable=AsyncMock) as mock_search:
        mock_search.return_value = [
            {"documentId": doc_a_id, "snippet": "black hole snippet", "fullText": "full", "relevanceScore": 0.95}
        ]
        # User B has no documents in their library, so search returns empty list
        results_b = client.post(
            "/api/search",
            json={"query": "black holes"},
            headers={"Authorization": f"Bearer {token_b}"}
        ).json()
        assert results_b == []
