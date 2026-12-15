"""Bootstrap a fresh database for deployment: load the bundled Olist data, funnel data and ML registry.

Idempotent: if the database already holds the full dataset, it exits immediately. Safe to run on every deploy.
Uses DATABASE_URL (or POSTGRES_* variables). The bundles in datasets/bundle/ contain the cleaned Olist
CSVs (CC BY-NC-SA 4.0, see docs/DATA_PROVENANCE.md); their SHA-256 values are checked before loading.

    python scripts/bootstrap_data.py
"""

from __future__ import annotations

import hashlib
import sys
import tarfile
import tempfile
import time
from pathlib import Path

from sqlalchemy import text

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import engine  # noqa: E402
from app.services.db_loader import load_processed_data_to_postgres  # noqa: E402
from app.services.funnel_loader import load_funnel_bytes  # noqa: E402
from app.utils.register_existing_models import register_existing_models_if_missing  # noqa: E402

BUNDLE_DIR = BACKEND_DIR.parent / "datasets" / "bundle"
EXPECTED_SHA256 = {
    "olist_processed.tar.gz": "3c056ae9f34a5f699561073660ae162946dec73c9b4c285a2ecdf96d001f17a2",
    "olist_marketing_funnel.tar.gz": "c6fcb999512eaaf6d187c7132e6491dba37d0ff1151e25be55508d167b8acd41",
}
EXPECTED_ORDERS = 99441


def _verify(name: str) -> Path:
    path = BUNDLE_DIR / name
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    if digest != EXPECTED_SHA256[name]:
        raise SystemExit(f"Bundle {name} failed its checksum ({digest}); refusing to load.")
    return path


def _safe_extract(archive: Path, dest: Path) -> None:
    with tarfile.open(archive) as tar:
        for member in tar.getmembers():
            target = (dest / member.name).resolve()
            if not str(target).startswith(str(dest.resolve())) or not member.isfile():
                raise SystemExit(f"Unsafe path in archive: {member.name}")
        tar.extractall(dest, filter="data")


def _already_loaded() -> bool:
    with engine.connect() as conn:
        try:
            orders = conn.execute(text("SELECT COUNT(*) FROM orders")).scalar_one()
            mv = conn.execute(text("SELECT COUNT(*) FROM mv_order_fact_summary")).scalar_one()
            leads = conn.execute(text("SELECT COUNT(*) FROM marketing_leads")).scalar_one()
        except Exception:
            return False
    return orders == EXPECTED_ORDERS and mv == EXPECTED_ORDERS and leads > 0


def main() -> int:
    started = time.time()
    if _already_loaded():
        print("bootstrap: database already holds the full dataset - nothing to do")
        return 0

    processed_archive = _verify("olist_processed.tar.gz")
    funnel_archive = _verify("olist_marketing_funnel.tar.gz")

    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        processed_dir = tmp_path / "processed"
        funnel_dir = tmp_path / "funnel"
        (tmp_path / "reports").mkdir()
        processed_dir.mkdir()
        funnel_dir.mkdir()
        _safe_extract(processed_archive, processed_dir)
        _safe_extract(funnel_archive, funnel_dir)

        print("bootstrap: loading core Olist tables ...", flush=True)
        summary = load_processed_data_to_postgres(
            processed_dir=processed_dir, report_dir=tmp_path / "reports", raw_dir=None
        )
        if not summary.get("all_counts_match") or summary.get("total_orphan_rows"):
            print(f"bootstrap: verification FAILED: {summary}")
            return 1
        print(f"bootstrap: core load verified (counts match, 0 orphans) in {time.time() - started:.0f}s", flush=True)

        print("bootstrap: loading marketing funnel ...", flush=True)
        result = load_funnel_bytes(
            engine,
            (funnel_dir / "olist_marketing_qualified_leads_dataset.csv").read_bytes(),
            (funnel_dir / "olist_closed_deals_dataset.csv").read_bytes(),
            source="bootstrap",
        )
        print(f"bootstrap: funnel loaded {result['marketing_leads']} leads / {result['closed_deals']} deals")

    print("bootstrap: registering trained models ...", flush=True)
    register_existing_models_if_missing()

    if not _already_loaded():
        print("bootstrap: post-load check FAILED")
        return 1
    print(f"bootstrap: done in {time.time() - started:.0f}s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
