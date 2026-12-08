"""Phase 2 tests for raw Olist dataset validation and ZIP extraction."""

from __future__ import annotations

import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.services.dataset_validator import (  # noqa: E402
    EXPECTED_OLIST_SCHEMAS,
    extract_zip_if_needed,
    validate_and_profile_raw_dataset,
)


class DatasetValidatorTests(unittest.TestCase):
    def test_raw_olist_dataset_present_and_valid(self) -> None:
        raw_dir = BACKEND_DIR.parent / "datasets" / "raw"
        report = validate_and_profile_raw_dataset(raw_dir=raw_dir)
        self.assertTrue(report["all_required_files_present"])
        self.assertEqual(report["missing_files"], [])
        self.assertEqual(report["total_files_validated"], 9)
        for filename in EXPECTED_OLIST_SCHEMAS:
            self.assertTrue(report["files"][filename]["schema_valid"], msg=filename)
            self.assertGreater(report["files"][filename]["row_count"], 0, msg=filename)

    def test_zip_extraction_handles_nested_archive_and_preserves_existing(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            zip_path = tmp_dir / "olist.zip"
            with zipfile.ZipFile(zip_path, "w") as zf:
                zf.writestr(
                    "nested/product_category_name_translation.csv",
                    "product_category_name,product_category_name_english\ninformatica,computers\n",
                )
            res = extract_zip_if_needed(tmp_dir)
            self.assertEqual(res.archive_used, "olist.zip")
            self.assertEqual(res.extracted_files, ["product_category_name_translation.csv"])
            self.assertTrue((tmp_dir / "product_category_name_translation.csv").exists())

            # Second run must not overwrite existing CSV
            res2 = extract_zip_if_needed(tmp_dir)
            self.assertEqual(res2.extracted_files, [])
            self.assertEqual(res2.skipped_existing, ["product_category_name_translation.csv"])


if __name__ == "__main__":
    unittest.main()
