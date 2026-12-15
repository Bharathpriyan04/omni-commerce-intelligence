"""Admin authentication: bcrypt password check and short-lived signed JWT access tokens.

Design: dashboards are read-only and public ("demo mode"). Everything that changes data (upload, refresh)
requires an admin token. If no admin credential or no APP_SECRET_KEY is configured, login is disabled
(503) and the protected endpoints stay locked - the safe default.
"""

from __future__ import annotations

import hmac
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import get_settings
from app.core.exceptions import AppError

_bearer = HTTPBearer(auto_error=False)
ALGORITHM = "HS256"
MIN_SECRET_LENGTH = 32


class AuthError(AppError):
    def __init__(self, message: str = "Authentication required.", status_code: int = 401) -> None:
        super().__init__(message=message, error_code="unauthorized", status_code=status_code)


class AuthNotConfiguredError(AppError):
    def __init__(self) -> None:
        super().__init__(
            message="Authentication is not configured on this server.",
            error_code="auth_not_configured",
            status_code=503,
        )


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("ascii")


def auth_configured() -> bool:
    s = get_settings()
    has_cred = bool(s.admin_password_hash or s.admin_password)
    return has_cred and len(s.app_secret_key) >= MIN_SECRET_LENGTH


def verify_admin_credentials(username: str, password: str) -> bool:
    s = get_settings()
    if not auth_configured():
        raise AuthNotConfiguredError()
    user_ok = hmac.compare_digest(username.encode("utf-8"), s.admin_username.encode("utf-8"))
    if s.admin_password_hash:
        try:
            pass_ok = bcrypt.checkpw(password.encode("utf-8")[:72], s.admin_password_hash.encode("ascii"))
        except ValueError:
            pass_ok = False
    else:
        pass_ok = hmac.compare_digest(password.encode("utf-8"), s.admin_password.encode("utf-8"))
    return user_ok and pass_ok


def create_access_token(subject: str) -> tuple[str, int]:
    s = get_settings()
    if not auth_configured():
        raise AuthNotConfiguredError()
    expires = datetime.now(timezone.utc) + timedelta(minutes=s.access_token_minutes)
    token = jwt.encode({"sub": subject, "exp": expires, "role": "admin"}, s.app_secret_key, algorithm=ALGORITHM)
    return token, s.access_token_minutes * 60


def require_admin(creds: HTTPAuthorizationCredentials | None = Depends(_bearer)) -> str:
    if not auth_configured():
        raise AuthNotConfiguredError()
    if creds is None:
        raise AuthError()
    try:
        payload = jwt.decode(creds.credentials, get_settings().app_secret_key, algorithms=[ALGORITHM])
    except jwt.PyJWTError as exc:
        raise AuthError("Invalid or expired token.") from exc
    if payload.get("role") != "admin":
        raise AuthError("Insufficient permissions.", status_code=403)
    return str(payload.get("sub", ""))
