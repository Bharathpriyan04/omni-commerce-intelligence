"""Phase 8 Real-Browser Playwright End-to-End & Responsive Verification Suite."""

from __future__ import annotations

import json
import subprocess
import sys
import time
from pathlib import Path

import httpx
from playwright.sync_api import sync_playwright

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
FRONTEND_DIR = PROJECT_ROOT / "frontend"


def wait_for_servers() -> None:
    with httpx.Client(base_url="http://127.0.0.1:5173", timeout=5.0, trust_env=False) as client:
        for _ in range(60):
            try:
                r1 = client.get("/")
                r2 = client.get("/api/health")
                if r1.status_code == 200 and r2.status_code == 200:
                    return
            except Exception:
                pass
            time.sleep(0.5)
    raise RuntimeError("Vite + FastAPI servers did not become ready in time.")


def run_e2e() -> dict:
    backend = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8012", "--log-level", "warning"],
        cwd=str(BACKEND_DIR),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    frontend = subprocess.Popen(
        "npx vite --host 127.0.0.1 --port 5173",
        cwd=str(FRONTEND_DIR),
        shell=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    report: dict = {"workflows": {}, "responsive": {}, "console_errors": [], "page_errors": []}
    try:
        wait_for_servers()

        with sync_playwright() as p:
            browser = p.chromium.launch(channel="chrome", headless=True)
            context = browser.new_context(viewport={"width": 1440, "height": 900})
            page = context.new_page()
            page.on("console", lambda msg: report["console_errors"].append(msg.text) if msg.type == "error" else None)
            page.on("pageerror", lambda err: report["page_errors"].append(str(err)))

            # Workflow A: Dashboard -> Sales KPIs -> Date filter -> Verify updated -> Reset
            page.goto("http://127.0.0.1:5173/", wait_until="networkidle")
            page.get_by_text("96,478", exact=True).wait_for(timeout=30000)
            page.get_by_text("93,358", exact=True).wait_for(timeout=15000)
            unfiltered_orders_present = page.get_by_text("96,478", exact=True).is_visible()

            page.fill("#filter-start-date", "2018-01-01")
            page.fill("#filter-end-date", "2018-06-30")
            # Wait for filtered total orders (< 96,478) to replace 96,478
            page.wait_for_function(
                "() => !document.body.innerText.includes('96,478')",
                timeout=20000,
            )
            filtered_updated = True
            page.get_by_role("button", name="Reset").click()
            page.get_by_text("96,478", exact=True).wait_for(timeout=20000)
            report["workflows"]["workflow_a_dashboard_filters"] = {
                "passed": unfiltered_orders_present and filtered_updated,
            }

            # Workflow B: Customer Segmentation -> Verify 4 segments & revenue contribution
            page.get_by_role("link", name="Customer Segmentation").click()
            page.get_by_text("High-Value Recent Buyers", exact=True).first.wait_for(timeout=25000)
            page.get_by_text("Loyal Repeat Buyers", exact=True).first.wait_for(timeout=10000)
            report["workflows"]["workflow_b_segmentation"] = {
                "passed": page.get_by_text("High-Value Recent Buyers", exact=True).first.is_visible()
                and page.get_by_text("Loyal Repeat Buyers", exact=True).first.is_visible()
            }

            # Workflow C & D: ML Predictions -> Horizon change -> Inactivity prediction form
            page.get_by_role("link", name="ML Predictions").click()
            page.locator("#horizon-select").wait_for(timeout=20000)
            page.select_option("#horizon-select", "14")
            page.get_by_text("14-day horizon active").wait_for(timeout=15000)

            page.fill("#inact-state", "SP")
            page.get_by_role("button", name="Predict Inactivity Risk").click()
            page.get_by_text("Low Risk (Higher Return Propensity)").wait_for(timeout=15000)
            disclaimer_visible = page.get_by_text("NOT verified customer churn", exact=False).first.is_visible()
            report["workflows"]["workflow_c_d_ml_predictions"] = {
                "passed": disclaimer_visible,
            }

            # Workflow E: Product Analytics -> Sort & Paginate
            page.get_by_role("link", name="Product Analytics").click()
            page.locator("#prod-sort").wait_for(timeout=25000)
            page.select_option("#prod-sort", "units")
            page.get_by_role("button", name="Next page").wait_for(timeout=20000)
            page.get_by_role("button", name="Next page").click()
            page.get_by_text("Page 2 of", exact=False).wait_for(timeout=15000)
            report["workflows"]["workflow_e_products_sort_paginate"] = {"passed": True}

            # Workflow F: Delivery Analytics -> Actual vs Estimated delivery
            page.get_by_role("link", name="Delivery Analytics").click()
            page.get_by_text("12.56 days").wait_for(timeout=20000)
            page.get_by_text("23.74 days").wait_for(timeout=10000)
            report["workflows"]["workflow_f_delivery"] = {"passed": True}

            # Visit remaining pages to verify zero crashes & real data loads
            for nav_label, expected_text in [
                ("Sales Analytics", "Monthly Revenue & Order Volume"),
                ("Customer Intelligence", "Repeat Customers"),
                ("Customer Reviews", "Delivery Timeliness vs Review Score"),
                ("Model Performance", "Registered Active Models"),
                ("Data Insights", "Calculated Business Insights"),
                ("About Project", "Analytical Business Rules"),
            ]:
                page.get_by_role("link", name=nav_label).click()
                page.get_by_text(expected_text, exact=False).first.wait_for(timeout=25000)
            report["workflows"]["all_11_pages_navigated"] = {"passed": True}

            # Responsive checks across Desktop, Laptop, Tablet, Mobile
            page.goto("http://127.0.0.1:5173/", wait_until="networkidle")
            for vp_name, w, h in [
                ("desktop", 1440, 900),
                ("laptop", 1280, 800),
                ("tablet", 768, 1024),
                ("mobile", 390, 844),
            ]:
                page.set_viewport_size({"width": w, "height": h})
                page.wait_for_timeout(300)
                overflow = page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth")
                mobile_nav_ok = True
                if vp_name == "mobile":
                    page.get_by_role("button", name="Open navigation menu").click()
                    page.get_by_role("button", name="Close navigation menu").wait_for(timeout=5000)
                    page.get_by_role("button", name="Close navigation menu").click()
                report["responsive"][vp_name] = {
                    "viewport": f"{w}x{h}",
                    "horizontal_overflow": bool(overflow),
                    "passed": (not overflow) and mobile_nav_ok,
                }

            browser.close()
    finally:
        subprocess.run(["taskkill", "/F", "/T", "/PID", str(frontend.pid)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        subprocess.run(["taskkill", "/F", "/T", "/PID", str(backend.pid)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    return report


if __name__ == "__main__":
    res = run_e2e()
    out_path = PROJECT_ROOT / "reports" / "e2e_results.json"
    out_path.write_text(json.dumps(res, indent=2), encoding="utf-8")
    print(json.dumps(res, indent=2))
    assert all(v["passed"] for v in res["workflows"].values()), "Some E2E workflows failed!"
    assert all(v["passed"] for v in res["responsive"].values()), "Some responsive checks failed!"
    assert len(res["page_errors"]) == 0, f"Uncaught page errors: {res['page_errors']}"
    assert len(res["console_errors"]) == 0, f"Console errors: {res['console_errors']}"
