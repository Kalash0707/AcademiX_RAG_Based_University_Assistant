"""
FastAPI dependencies for authentication and authorization.
Includes a short-TTL per-user profile cache to avoid hitting MongoDB Atlas
on every authenticated API request.
"""
import time
from fastapi import Request, HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from typing import Optional, Dict, Any
from bson import ObjectId
from app.config.database import get_database, find_one_with_projection
from app.core.security import decode_access_token

security = HTTPBearer(auto_error=False)

# Short-lived in-memory user profile cache: user_id -> (expires_at, user_dict)
_USER_CACHE_TTL_SECONDS = 60.0
_user_cache: Dict[str, tuple[float, Dict[str, Any]]] = {}


def invalidate_user_cache(user_id: Optional[str] = None) -> None:
    """Invalidate cached profile for one user (or all users if None)."""
    if user_id is None:
        _user_cache.clear()
    else:
        _user_cache.pop(str(user_id), None)


async def get_current_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)
) -> Dict[str, Any]:
    """
    Retrieve authenticated user from JWT Bearer token.
    Raises HTTPException 401 if missing or invalid.
    """
    token = None
    if credentials:
        token = credentials.credentials
    else:
        # Fallback to Authorization header if HTTPBearer didn't capture it
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            token = auth_header.split(" ", 1)[1].strip()

    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token is missing. Please log in.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_access_token(token)
    if not payload or not payload.get("sub"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token. Please log in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user_id = str(payload.get("sub"))
    now = time.monotonic()

    # Check TTL cache first (only cache when DB is real and not overridden in tests)
    db = get_database()
    cached = _user_cache.get(user_id)
    if cached and cached[0] > now:
        # Avoid serving stale cache if DB instance changed (e.g., unit tests with FakeDB)
        cached_db_id = cached[1].get("_db_id")
        if cached_db_id == id(db):
            return {k: v for k, v in cached[1].items() if k != "_db_id"}

    user = None
    if db is not None:
        try:
            user = await find_one_with_projection(
                db.users,
                {"_id": ObjectId(user_id)},
                {"password": 0},
            )
        except Exception:
            user = await find_one_with_projection(db.users, {"_id": user_id}, {"password": 0})

    if not user:
        # Fallback: if user was decoded but not found in DB, return payload info
        return {
            "id": user_id,
            "email": payload.get("email", ""),
            "fullName": payload.get("fullName", ""),
            "language": payload.get("language", "English (US)"),
        }

    profile = {
        "id": str(user["_id"]),
        "fullName": user.get("fullName", ""),
        "email": user.get("email", ""),
        "language": user.get("language", "English (US)"),
        "createdAt": user.get("createdAt").isoformat() if hasattr(user.get("createdAt"), "isoformat") else str(user.get("createdAt", "")),
    }

    _user_cache[user_id] = (now + _USER_CACHE_TTL_SECONDS, {**profile, "_db_id": id(db)})
    return profile


async def get_optional_current_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)
) -> Optional[Dict[str, Any]]:
    """
    Optional user dependency: returns user dict if valid token provided, else None.
    Does not raise 401.
    """
    try:
        return await get_current_user(request, credentials)
    except HTTPException:
        return None
