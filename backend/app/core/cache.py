"""Thread-safe in-memory TTL response cache for read-heavy analytics queries."""

from __future__ import annotations

import threading
import time
from typing import Any, Callable, TypeVar

T = TypeVar("T")


class TTLCache:
    def __init__(self, ttl_seconds: int = 120, max_entries: int = 256) -> None:
        self._ttl = ttl_seconds
        self._max_entries = max_entries
        self._store: dict[str, tuple[float, Any]] = {}
        self._lock = threading.Lock()

    def get(self, key: str) -> Any | None:
        with self._lock:
            entry = self._store.get(key)
            if entry is None:
                return None
            ts, val = entry
            if time.monotonic() - ts > self._ttl:
                del self._store[key]
                return None
            return val

    def set(self, key: str, value: Any) -> None:
        with self._lock:
            if len(self._store) >= self._max_entries:
                oldest_key = min(self._store, key=lambda k: self._store[k][0])
                del self._store[oldest_key]
            self._store[key] = (time.monotonic(), value)

    def clear(self) -> None:
        with self._lock:
            self._store.clear()

    def get_or_compute(
        self,
        key: str,
        fn: Callable[[], T],
        use_cache: bool = True,
        cache_if: Callable[[T], bool] | None = None,
    ) -> T:
        if use_cache:
            cached = self.get(key)
            if cached is not None:
                return cached
        val = fn()
        if use_cache and (cache_if is None or cache_if(val)):
            self.set(key, val)
        return val


analytics_cache = TTLCache(ttl_seconds=120, max_entries=256)
