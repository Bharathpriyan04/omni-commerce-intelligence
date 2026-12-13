"""Print a bcrypt hash for ADMIN_PASSWORD_HASH (the password is read without echo, never stored).

    python scripts/hash_password.py
"""

from __future__ import annotations

import getpass
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.security import hash_password  # noqa: E402

if __name__ == "__main__":
    pw = getpass.getpass("New admin password (min 12 characters): ")
    if len(pw) < 12:
        sys.exit("Password too short.")
    if pw != getpass.getpass("Repeat: "):
        sys.exit("Passwords do not match.")
    print(hash_password(pw))
