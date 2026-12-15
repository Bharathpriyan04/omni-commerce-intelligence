"""Test-wide settings: keep the API rate limiter out of the way of the many requests the suite makes."""

import os

os.environ.setdefault("RATE_LIMIT_PER_MINUTE", "100000")
os.environ.setdefault("LOGIN_RATE_LIMIT_PER_MINUTE", "100000")
