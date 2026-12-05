"""
Authentication router for AcademiX (JWT + MongoDB)
"""
from fastapi import APIRouter, HTTPException, Depends, status
from datetime import datetime, timezone
from bson import ObjectId
import logging

from app.config.database import get_database
from app.models.user import UserRegister, UserLogin, UserResponse, TokenResponse, UserPreferencesUpdate
from app.core.security import get_password_hash, verify_password, create_access_token
from app.core.dependencies import get_current_user, invalidate_user_cache
from app.pipelines.ml_chat import normalize_language

logger = logging.getLogger(__name__)
router = APIRouter()

SUPPORTED_LANGUAGES = {"English (US)", "Spanish", "French", "German", "Hindi"}


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(payload: UserRegister):
    """
    Register a new user with fullName, email, and password.
    Stores hashed password in MongoDB users collection and returns JWT token.
    """
    db = get_database()
    if db is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service unavailable."
        )

    email = payload.email.lower().strip()
    full_name = payload.fullName.strip()

    if not full_name:
        raise HTTPException(status_code=400, detail="Full name is required.")

    # Check if email is already registered
    existing_user = await db.users.find_one({"email": email})
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email already exists. Please log in."
        )

    # Hash password with bcrypt
    hashed_password = get_password_hash(payload.password)
    now = datetime.now(timezone.utc)

    # MongoDB user document
    user_doc = {
        "fullName": full_name,
        "email": email,
        "password": hashed_password,
        "language": "English (US)",
        "createdAt": now
    }

    result = await db.users.insert_one(user_doc)
    user_id = str(result.inserted_id)

    # Create JWT access token
    access_token = create_access_token({
        "sub": user_id,
        "email": email,
        "fullName": full_name
    })

    logger.info(f"User registered successfully: {email} (id: {user_id})")

    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        user=UserResponse(
            id=user_id,
            fullName=full_name,
            email=email,
            language="English (US)",
            createdAt=now.isoformat()
        )
    )


@router.post("/login", response_model=TokenResponse)
async def login(payload: UserLogin):
    """
    Authenticate user with email and password.
    Returns JWT access token and user profile on success.
    """
    db = get_database()
    if db is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service unavailable."
        )

    email = payload.email.lower().strip()
    user = await db.users.find_one({"email": email})

    if not user or not verify_password(payload.password, user.get("password", "")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password. Please try again.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user_id = str(user["_id"])
    full_name = user.get("fullName", "")
    user_language = normalize_language(user.get("language", "English (US)"))
    created_at = user.get("createdAt")
    created_at_str = created_at.isoformat() if hasattr(created_at, "isoformat") else str(created_at or "")

    access_token = create_access_token({
        "sub": user_id,
        "email": email,
        "fullName": full_name
    })

    logger.info(f"User logged in successfully: {email} (id: {user_id})")

    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        user=UserResponse(
            id=user_id,
            fullName=full_name,
            email=email,
            language=user_language,
            createdAt=created_at_str
        )
    )


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: dict = Depends(get_current_user)):
    """
    Get profile information for the authenticated user.
    """
    return UserResponse(
        id=current_user["id"],
        fullName=current_user["fullName"],
        email=current_user["email"],
        language=normalize_language(current_user.get("language", "English (US)")),
        createdAt=current_user.get("createdAt", "")
    )


@router.patch("/preferences", response_model=UserResponse)
async def update_preferences(
    payload: UserPreferencesUpdate,
    current_user: dict = Depends(get_current_user),
):
    """
    Persist per-user language preference in MongoDB users collection.
    """
    normalized = normalize_language(payload.language)
    if normalized not in SUPPORTED_LANGUAGES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported language '{payload.language}'. Supported languages: {', '.join(sorted(SUPPORTED_LANGUAGES))}.",
        )

    db = get_database()
    if db is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service unavailable.",
        )

    user_id = current_user["id"]
    try:
        filter_q = {"_id": ObjectId(user_id)}
    except Exception:
        filter_q = {"_id": user_id}

    await db.users.update_one(filter_q, {"$set": {"language": normalized}})
    invalidate_user_cache(user_id)

    return UserResponse(
        id=user_id,
        fullName=current_user["fullName"],
        email=current_user["email"],
        language=normalized,
        createdAt=current_user.get("createdAt", ""),
    )
