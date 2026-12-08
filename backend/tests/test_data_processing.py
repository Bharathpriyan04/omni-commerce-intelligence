"""Phase 3 tests for Olist data cleaning, missing values, duplicates, and FK integrity."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

import pandas as pd

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.services.data_processing import (  # noqa: E402
    clean_geolocation,
    clean_product_categories,
    clean_products,
    clean_reviews,
)


class DataProcessingTests(unittest.TestCase):
    def test_geolocation_dedup_and_outlier_filtering(self) -> None:
        raw_geo = pd.DataFrame(
            [
                # Exact duplicate + valid SP points + one crazy European/Asian outlier
                {"geolocation_zip_code_prefix": "1001", "geolocation_lat": -23.55, "geolocation_lng": -46.63, "geolocation_city": "Sao Paulo ", "geolocation_state": "sp"},
                {"geolocation_zip_code_prefix": "1001", "geolocation_lat": -23.55, "geolocation_lng": -46.63, "geolocation_city": "Sao Paulo ", "geolocation_state": "sp"},
                {"geolocation_zip_code_prefix": "1001", "geolocation_lat": -23.56, "geolocation_lng": -46.64, "geolocation_city": "sao paulo", "geolocation_state": "SP"},
                {"geolocation_zip_code_prefix": "1001", "geolocation_lat": 45.06, "geolocation_lng": 121.10, "geolocation_city": "sao paulo", "geolocation_state": "SP"},
            ]
        )
        cleaned, meta = clean_geolocation(raw_geo)
        self.assertEqual(len(cleaned), 1)
        self.assertEqual(cleaned.iloc[0]["geolocation_zip_code_prefix"], "01001")
        self.assertEqual(cleaned.iloc[0]["geolocation_city"], "sao paulo")
        self.assertEqual(cleaned.iloc[0]["geolocation_state"], "SP")
        self.assertAlmostEqual(cleaned.iloc[0]["geolocation_lat"], -23.555, places=3)
        self.assertEqual(int(cleaned.iloc[0]["sample_count"]), 2)
        self.assertEqual(meta["exact_duplicates_removed"], 1)
        self.assertEqual(meta["outlier_rows_excluded_before_median"], 1)

    def test_product_category_mapping_and_null_preservation(self) -> None:
        raw_trans = pd.DataFrame(
            [{"product_category_name": "informatica_acessorios", "product_category_name_english": "computers_accessories"}]
        )
        raw_prods = pd.DataFrame(
            [
                {
                    "product_id": "p1",
                    "product_category_name": "pc_gamer",
                    "product_name_lenght": 20,
                    "product_description_lenght": 100,
                    "product_photos_qty": 2,
                    "product_weight_g": 500,
                    "product_length_cm": 30,
                    "product_height_cm": 10,
                    "product_width_cm": 20,
                },
                {
                    "product_id": "p2",
                    "product_category_name": None,
                    "product_name_lenght": None,
                    "product_description_lenght": None,
                    "product_photos_qty": None,
                    "product_weight_g": None,
                    "product_length_cm": None,
                    "product_height_cm": None,
                    "product_width_cm": None,
                },
            ]
        )
        cats_df, cat_meta = clean_product_categories(raw_trans, raw_prods)
        self.assertIn("pc_gamer", set(cats_df["product_category_name"]))
        self.assertEqual(len(cat_meta["unmapped_categories_resolved"]), 1)

        prods_df, _ = clean_products(raw_prods, set(cats_df["product_category_name"]))
        self.assertIn("product_name_length", prods_df.columns)
        # Missing product values must remain NULL (not replaced with 0)
        p2_row = prods_df.loc[prods_df["product_id"] == "p2"].iloc[0]
        self.assertTrue(pd.isna(p2_row["product_category_name"]))
        self.assertTrue(pd.isna(p2_row["product_weight_g"]))
        self.assertTrue(pd.isna(p2_row["product_photos_qty"]))

    def test_reviews_preserve_duplicate_review_ids_across_distinct_orders(self) -> None:
        raw_reviews = pd.DataFrame(
            [
                {
                    "review_id": "rev_shared",
                    "order_id": "ord_1",
                    "review_score": 5,
                    "review_comment_title": "   ",
                    "review_comment_message": "Great product",
                    "review_creation_date": "2018-01-10 00:00:00",
                    "review_answer_timestamp": "2018-01-11 10:00:00",
                },
                {
                    "review_id": "rev_shared",
                    "order_id": "ord_2",
                    "review_score": 4,
                    "review_comment_title": None,
                    "review_comment_message": "",
                    "review_creation_date": "2018-01-10 00:00:00",
                    "review_answer_timestamp": "2018-01-11 10:00:00",
                },
            ]
        )
        cleaned, meta = clean_reviews(raw_reviews, {"ord_1", "ord_2"})
        self.assertEqual(len(cleaned), 2)
        self.assertEqual(meta["duplicate_review_ids_across_orders_preserved"], 1)
        self.assertTrue(pd.isna(cleaned.iloc[0]["review_comment_title"]))
        self.assertTrue(pd.isna(cleaned.iloc[1]["review_comment_message"]))

    def test_processed_csvs_reconcile_and_preserve_fk_integrity(self) -> None:
        processed_dir = BACKEND_DIR.parent / "datasets" / "processed"
        cats = pd.read_csv(processed_dir / "product_categories.csv")
        prods = pd.read_csv(processed_dir / "products.csv")
        custs = pd.read_csv(processed_dir / "customers.csv", dtype={"customer_zip_code_prefix": "string"})
        sellers = pd.read_csv(processed_dir / "sellers.csv", dtype={"seller_zip_code_prefix": "string"})
        orders = pd.read_csv(processed_dir / "orders.csv")
        items = pd.read_csv(processed_dir / "order_items.csv")
        payments = pd.read_csv(processed_dir / "payments.csv")
        reviews = pd.read_csv(processed_dir / "reviews.csv")
        geo = pd.read_csv(processed_dir / "geolocation.csv", dtype={"geolocation_zip_code_prefix": "string"})

        self.assertEqual(len(cats), 73)
        self.assertEqual(len(geo), 19015)
        self.assertEqual(len(custs), 99441)
        self.assertEqual(len(sellers), 3095)
        self.assertEqual(len(prods), 32951)
        self.assertEqual(len(orders), 99441)
        self.assertEqual(len(items), 112650)
        self.assertEqual(len(payments), 103886)
        self.assertEqual(len(reviews), 99224)

        # FK checks
        self.assertTrue(set(prods["product_category_name"].dropna()).issubset(set(cats["product_category_name"])))
        self.assertTrue(set(orders["customer_id"]).issubset(set(custs["customer_id"])))
        self.assertTrue(set(items["order_id"]).issubset(set(orders["order_id"])))
        self.assertTrue(set(items["product_id"]).issubset(set(prods["product_id"])))
        self.assertTrue(set(items["seller_id"]).issubset(set(sellers["seller_id"])))
        self.assertTrue(set(payments["order_id"]).issubset(set(orders["order_id"])))
        self.assertTrue(set(reviews["order_id"]).issubset(set(orders["order_id"])))


if __name__ == "__main__":
    unittest.main()
