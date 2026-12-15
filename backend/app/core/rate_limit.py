"""Small in-memory sliding-window rate limiter (per client IP, per process).

Good enough for a single-instance deployment (Render free tier runs one worker). Behind multiple workers
or instances, replace with a shared store such as Redis.
"""

from __future__ import annotations

import time
from collections import defaultdict, deque

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.config import get_settings


class SlidingWindow:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, key: str, limit: int, window_seconds: float = 60.0) -> tuple[bool, int]:
        now = time.monotonic()
        q = self._hits[key]
        while q and now - q[0] > window_seconds:
            q.popleft()
        if len(q) >= limit:
            return False, max(1, int(window_seconds - (now - q[0])) + 1)
        q.append(now)
        return True, 0


def client_ip(request: Request) -> str:
    # Behind Render's proxy the LAST X-Forwarded-For entry is the one the proxy itself appended; earlier
    # entries are client-supplied and could be spoofed to dodge the limit.
    fwd = request.headers.get("x-forwarded-for")
    if fwd:
        return fwd.split(",")[-1].strip()
    return request.client.host if request.client else "unknown"


class RateLimitMiddleware(BaseHTTPMiddleware):
    def __init__(self, app) -> None:
        super().__init__(app)
        self.window = SlidingWindow()

    async def dispatch(self, request: Request, call_next):
        if request.method == "OPTIONS" or request.url.path == "/api/health":
            return await call_next(request)
        s = get_settings()
        ip = client_ip(request)
        is_login = request.url.path == "/api/auth/login"
        limit = s.login_rate_limit_per_minute if is_login else s.rate_limit_per_minute
        ok, retry = self.window.allow(f"{'login' if is_login else 'api'}:{ip}", limit)
        if not ok:
            return JSONResponse(
                status_code=429,
                headers={"Retry-After": str(retry)},
                content={"error": "rate_limited", "message": "Too many requests. Try again shortly.", "details": None},
            )
        return await call_next(request)
