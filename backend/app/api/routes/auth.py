"""Admin login endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.core.security import (
    AuthError,
    auth_configured,
    create_access_token,
    require_admin,
    verify_admin_credentials,
)

router = APIRouter(prefix="/auth", tags=["Auth"])


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=128)
    password: str = Field(min_length=1, max_length=256)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int


class AuthStatus(BaseModel):
    auth_configured: bool
    authenticated: bool = False
    username: str | None = None


@router.post("/login", response_model=TokenResponse, summary="Admin login")
def login(body: LoginRequest) -> TokenResponse:
    if not verify_admin_credentials(body.username, body.password):
        raise AuthError("Incorrect username or password.")
    token, ttl = create_access_token(body.username)
    return TokenResponse(access_token=token, expires_in=ttl)


@router.get("/status", response_model=AuthStatus, summary="Whether admin login is available")
def status() -> AuthStatus:
    return AuthStatus(auth_configured=auth_configured())


@router.get("/me", response_model=AuthStatus, summary="Validate the current token")
def me(username: str = Depends(require_admin)) -> AuthStatus:
    return AuthStatus(auth_configured=True, authenticated=True, username=username)
