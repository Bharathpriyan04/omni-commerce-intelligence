"""Dataset collection, ZIP extraction, schema validation, and raw data quality profiling."""

from __future__ import annotations

import csv
import json
import zipfile
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import pandas as pd


EXPECTED_OLIST_SCHEMAS: dict[str, list[str]] = {
    "olist_customers_dataset.csv": [
        "customer_id",
        "customer_unique_id",
        "customer_zip_code_prefix",
        "customer_city",
        "customer_state",
    ],
    "olist_orders_dataset.csv": [
        "order_id",
        "customer_id",
        "order_status",
        "order_purchase_timestamp",
        "order_approved_at",
        "order_delivered_carrier_date",
        "order_delivered_customer_date",
        "order_estimated_delivery_date",
    ],
    "olist_order_items_dataset.csv": [
        "order_id",
        "order_item_id",
        "product_id",
        "seller_id",
        "shipping_limit_date",
        "price",
        "freight_value",
    ],
    "olist_products_dataset.csv": [
        "product_id",
        "product_category_name",
        "product_name_lenght",
        "product_description_lenght",
        "product_photos_qty",
        "product_weight_g",
        "product_length_cm",
        "product_height_cm",
        "product_width_cm",
    ],
    "olist_sellers_dataset.csv": [
        "seller_id",
        "seller_zip_code_prefix",
        "seller_city",
        "seller_state",
    ],
    "olist_order_payments_dataset.csv": [
        "order_id",
        "payment_sequential",
        "payment_type",
        "payment_installments",
        "payment_value",
    ],
    "olist_order_reviews_dataset.csv": [
        "review_id",
        "order_id",
        "review_score",
        "review_comment_title",
        "review_comment_message",
        "review_creation_date",
        "review_answer_timestamp",
    ],
    "olist_geolocation_dataset.csv": [
        "geolocation_zip_code_prefix",
        "geolocation_lat",
        "geolocation_lng",
        "geolocation_city",
        "geolocation_state",
    ],
    "product_category_name_translation.csv": [
        "product_category_name",
        "product_category_name_english",
    ],
}

PRIMARY_KEY_CANDIDATES: dict[str, list[str]] = {
    "olist_customers_dataset.csv": ["customer_id"],
    "olist_orders_dataset.csv": ["order_id"],
    "olist_order_items_dataset.csv": ["order_id", "order_item_id"],
    "olist_products_dataset.csv": ["product_id"],
    "olist_sellers_dataset.csv": ["seller_id"],
    "olist_order_payments_dataset.csv": ["order_id", "payment_sequential"],
    "olist_order_reviews_dataset.csv": ["review_id", "order_id"],
    "olist_geolocation_dataset.csv": [],
    "product_category_name_translation.csv": ["product_category_name"],
}

DATETIME_COLUMNS: dict[str, list[str]] = {
    "olist_orders_dataset.csv": [
        "order_purchase_timestamp",
        "order_approved_at",
        "order_delivered_carrier_date",
        "order_delivered_customer_date",
        "order_estimated_delivery_date",
    ],
    "olist_order_items_dataset.csv": ["shipping_limit_date"],
    "olist_order_reviews_dataset.csv": [
        "review_creation_date",
        "review_answer_timestamp",
    ],
}

NON_NEGATIVE_NUMERIC_COLUMNS: dict[str, list[str]] = {
    "olist_order_items_dataset.csv": ["price", "freight_value"],
    "olist_order_payments_dataset.csv": ["payment_installments", "payment_value"],
    "olist_products_dataset.csv": [
        "product_name_lenght",
        "product_description_lenght",
        "product_photos_qty",
        "product_weight_g",
        "product_length_cm",
        "product_height_cm",
        "product_width_cm",
    ],
}

STRING_CODE_COLUMNS: dict[str, list[str]] = {
    "olist_customers_dataset.csv": ["customer_zip_code_prefix"],
    "olist_sellers_dataset.csv": ["seller_zip_code_prefix"],
    "olist_geolocation_dataset.csv": ["geolocation_zip_code_prefix"],
}


@dataclass
class ZipExtractionResult:
    extracted_files: list[str]
    skipped_existing: list[str]
    archive_used: str | None


def extract_zip_if_needed(raw_dir: Path) -> ZipExtractionResult:
    """Extract CSVs from any ZIP in raw_dir without overwriting existing raw CSVs."""
    raw_dir.mkdir(parents=True, exist_ok=True)
    zip_files = sorted(raw_dir.glob("*.zip"))
    if not zip_files:
        return ZipExtractionResult(extracted_files=[], skipped_existing=[], archive_used=None)

    archive_path = zip_files[0]
    extracted: list[str] = []
    skipped: list[str] = []
    expected_names = set(EXPECTED_OLIST_SCHEMAS.keys())

    with zipfile.ZipFile(archive_path, "r") as zf:
        for member in zf.infolist():
            if member.is_dir():
                continue
            base_name = Path(member.filename).name
            if not base_name.endswith(".csv"):
                continue
            if expected_names and base_name not in expected_names:
                continue
            target_path = (raw_dir / base_name).resolve()
            if target_path.parent != raw_dir.resolve():
                raise ValueError(f"Unsafe ZIP entry path detected: {member.filename}")
            if target_path.exists():
                skipped.append(base_name)
                continue
            with zf.open(member, "r") as src, open(target_path, "wb") as dst:
                dst.write(src.read())
            extracted.append(base_name)

    return ZipExtractionResult(
        extracted_files=extracted,
        skipped_existing=skipped,
        archive_used=archive_path.name,
    )


def detect_encoding_and_delimiter(file_path: Path) -> tuple[str, str]:
    """Detect CSV encoding and delimiter using a sample of bytes."""
    raw_bytes = file_path.read_bytes()[:65536]
    encoding = "utf-8"
    for candidate in ("utf-8-sig", "utf-8", "latin-1"):
        try:
            sample_text = raw_bytes.decode(candidate)
            encoding = candidate
            break
        except UnicodeDecodeError:
            continue
    else:
        sample_text = raw_bytes.decode("latin-1", errors="replace")
        encoding = "latin-1"

    try:
        dialect = csv.Sniffer().sniff(sample_text, delimiters=",;\t|")
        delimiter = dialect.delimiter
    except csv.Error:
        delimiter = ","

    return encoding, delimiter


def _read_csv_preserving_codes(file_path: Path, filename: str, encoding: str, delimiter: str) -> pd.DataFrame:
    dtype_overrides = {col: "string" for col in STRING_CODE_COLUMNS.get(filename, [])}
    return pd.read_csv(
        file_path,
        encoding=encoding,
        sep=delimiter,
        dtype=dtype_overrides if dtype_overrides else None,
        low_memory=False,
    )


def validate_and_profile_raw_dataset(raw_dir: Path, report_dir: Path | None = None) -> dict[str, Any]:
    """Validate all 9 Olist CSV files and generate an authentic data quality report."""
    zip_result = extract_zip_if_needed(raw_dir)

    missing_files: list[str] = []
    file_reports: dict[str, Any] = {}
    loaded_frames: dict[str, pd.DataFrame] = {}

    for filename, expected_cols in EXPECTED_OLIST_SCHEMAS.items():
        file_path = raw_dir / filename
        if not file_path.exists():
            missing_files.append(filename)
            continue

        encoding, delimiter = detect_encoding_and_delimiter(file_path)
        df = _read_csv_preserving_codes(file_path, filename, encoding, delimiter)
        loaded_frames[filename] = df

        actual_cols = list(df.columns)
        missing_cols = [c for c in expected_cols if c not in actual_cols]
        extra_cols = [c for c in actual_cols if c not in expected_cols]

        null_counts = {col: int(df[col].isna().sum()) for col in actual_cols}
        null_pcts = {
            col: round((int(df[col].isna().sum()) / len(df) * 100.0), 4) if len(df) > 0 else 0.0
            for col in actual_cols
        }

        exact_dup_rows = int(df.duplicated().sum())
        pk_cols = PRIMARY_KEY_CANDIDATES.get(filename, [])
        pk_dup_count = int(df.duplicated(subset=pk_cols).sum()) if pk_cols and not missing_cols else None

        datetime_issues: dict[str, int] = {}
        for dt_col in DATETIME_COLUMNS.get(filename, []):
            if dt_col in df.columns:
                non_null = df[dt_col].dropna()
                parsed = pd.to_datetime(non_null, errors="coerce")
                datetime_issues[dt_col] = int(parsed.isna().sum())

        negative_value_counts: dict[str, int] = {}
        for num_col in NON_NEGATIVE_NUMERIC_COLUMNS.get(filename, []):
            if num_col in df.columns:
                numeric_series = pd.to_numeric(df[num_col], errors="coerce")
                negative_value_counts[num_col] = int((numeric_series < 0).sum())

        file_reports[filename] = {
            "file_size_bytes": file_path.stat().st_size,
            "encoding": encoding,
            "delimiter": delimiter,
            "row_count": int(len(df)),
            "column_count": int(len(actual_cols)),
            "columns": [
                {
                    "name": col,
                    "dtype": str(df[col].dtype),
                    "null_count": null_counts[col],
                    "null_percentage": null_pcts[col],
                }
                for col in actual_cols
            ],
            "schema_valid": len(missing_cols) == 0 and len(extra_cols) == 0,
            "missing_expected_columns": missing_cols,
            "unexpected_columns": extra_cols,
            "exact_duplicate_rows": exact_dup_rows,
            "primary_key_columns": pk_cols,
            "primary_key_duplicate_count": pk_dup_count,
            "datetime_parse_failures": datetime_issues,
            "negative_value_counts": negative_value_counts,
        }

    # Cross-table referential integrity checks
    fk_checks: list[dict[str, Any]] = []
    fk_pairs = [
        ("olist_orders_dataset.csv", "customer_id", "olist_customers_dataset.csv", "customer_id"),
        ("olist_order_items_dataset.csv", "order_id", "olist_orders_dataset.csv", "order_id"),
        ("olist_order_items_dataset.csv", "product_id", "olist_products_dataset.csv", "product_id"),
        ("olist_order_items_dataset.csv", "seller_id", "olist_sellers_dataset.csv", "seller_id"),
        ("olist_order_payments_dataset.csv", "order_id", "olist_orders_dataset.csv", "order_id"),
        ("olist_order_reviews_dataset.csv", "order_id", "olist_orders_dataset.csv", "order_id"),
        (
            "olist_products_dataset.csv",
            "product_category_name",
            "product_category_name_translation.csv",
            "product_category_name",
        ),
    ]
    for child_file, child_col, parent_file, parent_col in fk_pairs:
        if child_file in loaded_frames and parent_file in loaded_frames:
            child_vals = loaded_frames[child_file][child_col].dropna().unique()
            parent_vals = set(loaded_frames[parent_file][parent_col].dropna().unique())
            orphan_values = [v for v in child_vals if v not in parent_vals]
            fk_checks.append(
                {
                    "child_table": child_file,
                    "child_column": child_col,
                    "parent_table": parent_file,
                    "parent_column": parent_col,
                    "distinct_child_values": int(len(child_vals)),
                    "orphan_distinct_values": int(len(orphan_values)),
                    "sample_orphans": [str(v) for v in orphan_values[:10]],
                }
            )

    # Business-rule sanity checks on raw data
    domain_checks: dict[str, Any] = {}
    if "olist_orders_dataset.csv" in loaded_frames:
        orders_df = loaded_frames["olist_orders_dataset.csv"]
        domain_checks["order_status_counts"] = {
            str(k): int(v) for k, v in orders_df["order_status"].value_counts(dropna=False).items()
        }
    if "olist_order_reviews_dataset.csv" in loaded_frames:
        reviews_df = loaded_frames["olist_order_reviews_dataset.csv"]
        domain_checks["duplicate_review_ids"] = int(reviews_df["review_id"].duplicated().sum())
        domain_checks["review_score_counts"] = {
            str(k): int(v) for k, v in reviews_df["review_score"].value_counts(dropna=False).items()
        }
    if "olist_order_payments_dataset.csv" in loaded_frames:
        pay_df = loaded_frames["olist_order_payments_dataset.csv"]
        domain_checks["payment_type_counts"] = {
            str(k): int(v) for k, v in pay_df["payment_type"].value_counts(dropna=False).items()
        }
        domain_checks["zero_value_payments"] = int((pay_df["payment_value"] == 0).sum())
    if "olist_geolocation_dataset.csv" in loaded_frames:
        geo_df = loaded_frames["olist_geolocation_dataset.csv"]
        domain_checks["geolocation_unique_zip_prefixes"] = int(
            geo_df["geolocation_zip_code_prefix"].nunique(dropna=True)
        )

    total_rows = sum(item["row_count"] for item in file_reports.values())
    report: dict[str, Any] = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "raw_directory": str(raw_dir),
        "zip_extraction": {
            "archive_used": zip_result.archive_used,
            "extracted_files": zip_result.extracted_files,
            "skipped_existing": zip_result.skipped_existing,
        },
        "all_required_files_present": len(missing_files) == 0,
        "missing_files": missing_files,
        "total_files_validated": len(file_reports),
        "total_raw_records": total_rows,
        "files": file_reports,
        "foreign_key_checks": fk_checks,
        "domain_checks": domain_checks,
    }

    if report_dir is not None:
        report_dir.mkdir(parents=True, exist_ok=True)
        json_path = report_dir / "raw_data_quality_report.json"
        md_path = report_dir / "raw_data_quality_report.md"
        json_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
        md_path.write_text(_render_markdown_report(report), encoding="utf-8")

    return report


def _render_markdown_report(report: dict[str, Any]) -> str:
    lines = [
        "# Raw Olist Dataset Validation & Data Quality Report",
        "",
        f"- **Generated (UTC):** {report['generated_at_utc']}",
        f"- **Raw Directory:** `{report['raw_directory']}`",
        f"- **All 9 Required Files Present:** `{report['all_required_files_present']}`",
        f"- **Total Raw Records Across All Files:** `{report['total_raw_records']:,}`",
        "",
        "## 1. File Inventory & Schema Validation",
        "",
        "| File | Rows | Cols | Encoding | Delimiter | Schema Valid | Exact Dups | PK Dups |",
        "|---|---:|---:|---|---|---|---:|---:|",
    ]
    for fname, info in report["files"].items():
        pk_dup = "N/A" if info["primary_key_duplicate_count"] is None else f"{info['primary_key_duplicate_count']:,}"
        lines.append(
            f"| `{fname}` | {info['row_count']:,} | {info['column_count']} | "
            f"`{info['encoding']}` | `{info['delimiter']}` | `{info['schema_valid']}` | "
            f"{info['exact_duplicate_rows']:,} | {pk_dup} |"
        )

    lines.extend(["", "## 2. Missing Values & Anomaly Summary", ""])
    for fname, info in report["files"].items():
        null_cols = [c for c in info["columns"] if c["null_count"] > 0]
        dt_fails = {k: v for k, v in info["datetime_parse_failures"].items() if v > 0}
        neg_vals = {k: v for k, v in info["negative_value_counts"].items() if v > 0}
        lines.append(f"### `{fname}`")
        if null_cols:
            for c in null_cols:
                lines.append(f"- Missing `{c['name']}`: {c['null_count']:,} ({c['null_percentage']}%)")
        else:
            lines.append("- No missing values.")
        if dt_fails:
            lines.append(f"- Datetime parse failures: {dt_fails}")
        if neg_vals:
            lines.append(f"- Negative values: {neg_vals}")
        lines.append("")

    lines.extend(
        [
            "## 3. Cross-Table Foreign-Key Integrity",
            "",
            "| Child Table.Column | Parent Table.Column | Distinct Child Values | Orphan Values |",
            "|---|---|---:|---:|",
        ]
    )
    for fk in report["foreign_key_checks"]:
        lines.append(
            f"| `{fk['child_table']}.{fk['child_column']}` | `{fk['parent_table']}.{fk['parent_column']}` | "
            f"{fk['distinct_child_values']:,} | {fk['orphan_distinct_values']:,} |"
        )

    lines.extend(["", "## 4. Raw Domain Distribution Checks", ""])
    for key, val in report["domain_checks"].items():
        lines.append(f"- **{key}:** `{val}`")

    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    project_root = Path(__file__).resolve().parents[3]
    result = validate_and_profile_raw_dataset(
        raw_dir=project_root / "datasets" / "raw",
        report_dir=project_root / "reports",
    )
    print(f"Validated {result['total_files_validated']} files, total raw rows: {result['total_raw_records']:,}")
    print(f"Missing files: {result['missing_files']}")
