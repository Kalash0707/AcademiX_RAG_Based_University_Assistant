"""
User models and schemas for AcademiX
"""
from datetime import datetime, timezone
from typing import Optional
from pydantic import BaseModel, EmailStr, Field, ConfigDict


class UserRegister(BaseModel):
    """Schema for user registration request"""
    fullName: str = Field(..., min_length=1, max_length=100)
    email: EmailStr
    password: str = Field(..., min_length=6)


class UserLogin(BaseModel):
    """Schema for user login request"""
    email: EmailStr
    password: str


class UserResponse(BaseModel):
    """Schema for user data in responses (excluding password)"""
    id: str
    fullName: str
    email: str
    language: str = "English (US)"
    createdAt: str

    model_config = ConfigDict(populate_by_name=True)


class UserPreferencesUpdate(BaseModel):
    """Schema for updating user preferences (e.g. preferred output language)"""
    language: str = Field(..., min_length=2, max_length=40)


class TokenResponse(BaseModel):
    """Schema for authentication token response"""
    access_token: str
    token_type: str = "bearer"
    user: UserResponse
