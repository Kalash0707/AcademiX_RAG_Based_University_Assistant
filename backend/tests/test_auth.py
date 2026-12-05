import pytest
from fastapi.testclient import TestClient
from unittest.mock import AsyncMock, patch, MagicMock
from bson import ObjectId
from datetime import datetime, timezone
from contextlib import asynccontextmanager

from app.main import app
from app.core.security import get_password_hash, create_access_token


@pytest.fixture
def client():
    @asynccontextmanager
    async def mock_ls(app):
        yield
    app.router.lifespan_context = mock_ls
    with TestClient(app) as test_client:
        yield test_client


class MockUsersCollection:
    def __init__(self):
        self.users = {}

    async def find_one(self, query):
        if "_id" in query:
            uid = str(query["_id"])
            for u in self.users.values():
                if str(u["_id"]) == uid:
                    return u
            return None
        if "email" in query:
            return self.users.get(query["email"])
        return None

    async def insert_one(self, doc):
        doc_copy = doc.copy()
        new_id = ObjectId()
        doc_copy["_id"] = new_id
        self.users[doc_copy["email"]] = doc_copy
        mock_result = MagicMock()
        mock_result.inserted_id = new_id
        return mock_result


@pytest.fixture
def mock_auth_db():
    mock_users = MockUsersCollection()
    mock_db = MagicMock()
    mock_db.users = mock_users

    with patch("app.routers.auth.get_database", return_value=mock_db), \
         patch("app.core.dependencies.get_database", return_value=mock_db):
        yield mock_users


def test_register_success(client, mock_auth_db):
    response = client.post("/api/auth/register", json={
        "fullName": "Jane Doe",
        "email": "jane@example.com",
        "password": "securepassword123"
    })
    assert response.status_code == 201
    data = response.json()
    assert "access_token" in data
    assert data["token_type"] == "bearer"
    assert data["user"]["fullName"] == "Jane Doe"
    assert data["user"]["email"] == "jane@example.com"
    assert "id" in data["user"]


def test_register_duplicate_email(client, mock_auth_db):
    client.post("/api/auth/register", json={
        "fullName": "Jane Doe",
        "email": "duplicate@example.com",
        "password": "securepassword123"
    })
    response = client.post("/api/auth/register", json={
        "fullName": "Jane Doe 2",
        "email": "duplicate@example.com",
        "password": "password456"
    })
    assert response.status_code == 400
    assert "already exists" in response.json()["detail"].lower()


def test_login_success(client, mock_auth_db):
    # Pre-register user
    client.post("/api/auth/register", json={
        "fullName": "John Smith",
        "email": "john@example.com",
        "password": "mypassword123"
    })

    # Login
    response = client.post("/api/auth/login", json={
        "email": "john@example.com",
        "password": "mypassword123"
    })
    assert response.status_code == 200
    data = response.json()
    assert "access_token" in data
    assert data["user"]["email"] == "john@example.com"
    assert data["user"]["fullName"] == "John Smith"


def test_login_invalid_password(client, mock_auth_db):
    client.post("/api/auth/register", json={
        "fullName": "John Smith",
        "email": "john2@example.com",
        "password": "correctpassword"
    })

    response = client.post("/api/auth/login", json={
        "email": "john2@example.com",
        "password": "wrongpassword"
    })
    assert response.status_code == 401
    assert "Invalid email or password" in response.json()["detail"]


def test_get_me_authenticated(client, mock_auth_db):
    reg_res = client.post("/api/auth/register", json={
        "fullName": "Alice Walker",
        "email": "alice@example.com",
        "password": "alicepassword123"
    })
    token = reg_res.json()["access_token"]

    response = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 200
    data = response.json()
    assert data["email"] == "alice@example.com"
    assert data["fullName"] == "Alice Walker"


def test_get_me_unauthorized(client):
    response = client.get("/api/auth/me")
    assert response.status_code == 401
