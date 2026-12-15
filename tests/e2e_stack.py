"""Cross-platform end-to-end check against the real stack (FastAPI + Postgres + built React app).

Prereqs: Postgres loaded with the Olist data, `npm run build` done in frontend/ with
VITE_API_BASE_URL=http://127.0.0.1:8012, and Playwright + Chromium installed.

    POSTGRES_HOST=127.0.0.1 POSTGRES_PASSWORD=... python tests/e2e_stack.py
(Set BACKEND_PYTHON to the interpreter that has the backend requirements if different from this one.)

Starts uvicorn (:8012) and `vite preview` (:4173) itself, drives a real headless browser, writes
reports/e2e_stack_results.json and exits non-zero on any failure. Uses a throw-away admin credential.
"""

from __future__ import annotations

import json
import os
import secrets
import subprocess
import sys
import time
from pathlib import Path

import urllib.request
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
WEB = "http://127.0.0.1:4173"
API = "http://127.0.0.1:8012"
ADMIN_PW = "e2e-" + secrets.token_hex(8)


def wait_ready() -> None:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    for _ in range(80):
        try:
            if opener.open(f"{API}/api/health", timeout=5).status == 200 and opener.open(WEB, timeout=5).status == 200:
                return
        except Exception:
            pass
        time.sleep(0.5)
    raise RuntimeError("servers did not become ready")


def main() -> int:
    env = {
        **os.environ,
        "PYTHONPATH": str(ROOT / "backend"),
        "CORS_ORIGINS": f"{WEB},http://localhost:4173",
        "APP_SECRET_KEY": secrets.token_urlsafe(48),
        "ADMIN_PASSWORD": ADMIN_PW,
        "RATE_LIMIT_PER_MINUTE": "100000",
    }
    be = subprocess.Popen([os.environ.get("BACKEND_PYTHON", sys.executable), "-m", "uvicorn", "app.main:app", "--port", "8012", "--log-level", "warning"],
                          cwd=ROOT / "backend", env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    fe = subprocess.Popen(["npx", "vite", "preview", "--host", "127.0.0.1", "--port", "4173"],
                          cwd=ROOT / "frontend", stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    results: dict = {"checks": {}, "console_errors": [], "page_errors": []}
    expecting_401 = {"on": False}  # the deliberate wrong-password step makes the browser log one 401

    def check(name: str, ok: bool, detail: str = "") -> None:
        results["checks"][name] = {"passed": bool(ok), "detail": detail}
        print(("PASS " if ok else "FAIL ") + name + (f" - {detail}" if detail else ""))

    try:
        wait_ready()
        with sync_playwright() as p:
            browser = p.chromium.launch()
            ctx = browser.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
            page = ctx.new_page()
            page.on("console", lambda m: results["console_errors"].append(m.text) if m.type == "error" and not (expecting_401["on"] and "401" in m.text) else None)
            page.on("pageerror", lambda e: results["page_errors"].append(str(e)))

            # 1. Every page renders real content (no crash) and the key numbers match the API.
            summary = json.load(urllib.request.build_opener(urllib.request.ProxyHandler({})).open(f"{API}/api/dashboard/summary", timeout=60))
            page.goto(WEB + "/", wait_until="networkidle")
            page.get_by_text(f"{summary['total_orders']:,}", exact=True).first.wait_for(timeout=30000)
            check("overview_shows_api_order_count", True, f"{summary['total_orders']:,}")

            pages = {
                "/sales": "Monthly Revenue Skyline", "/products": "Category Revenue Towers",
                "/segmentation": "Customer Segmentation", "/customers": "Repeat Customers",
                "/delivery": "Delivery", "/reviews": "Review", "/marketing": "Marketing Qualified Leads",
                "/data": "KPI Reconciliation", "/ml-predictions": "Forecast", "/model-performance": "Registered",
                "/insights": "Insights", "/about": "Analytical Business Rules",
            }
            for path, text in pages.items():
                page.goto(WEB + path, wait_until="networkidle")
                try:
                    page.get_by_text(text, exact=False).first.wait_for(timeout=30000)
                    check(f"page{path}", True)
                except Exception as exc:  # noqa: BLE001
                    check(f"page{path}", False, str(exc)[:120])

            # 2. 3D scenes draw a canvas, and the 2D table alternative replaces it.
            for path in ("/sales", "/products", "/segmentation"):
                page.goto(WEB + path, wait_until="networkidle")
                page.wait_for_selector("canvas", timeout=30000)
                n = page.locator("canvas").count()
                check(f"3d_canvas{path}", n >= 1, f"{n} canvas")
            page.goto(WEB + "/sales", wait_until="networkidle")
            page.wait_for_selector("canvas", timeout=30000)
            before = page.locator("canvas").count()
            page.get_by_role("button", name="2D table").first.click()
            page.wait_for_timeout(800)
            check("2d_table_toggle_removes_a_canvas", page.locator("canvas").count() == before - 1)

            # 3. Dark theme toggles, applies, and survives reload.
            page.goto(WEB + "/", wait_until="networkidle")
            page.get_by_role("button", name="Switch to dark theme").click()
            dark = page.evaluate("document.documentElement.classList.contains('dark')")
            bg = page.evaluate("getComputedStyle(document.body).backgroundColor")
            page.reload(wait_until="networkidle")
            persisted = page.evaluate("document.documentElement.classList.contains('dark')")
            check("dark_theme_applies_and_persists", dark and persisted and bg != "rgb(255, 255, 255)", f"body bg {bg}")
            page.get_by_role("button", name="Switch to light theme").click()

            # 4. Admin login: wrong password rejected, right password unlocks tools, refresh works.
            page.goto(WEB + "/data", wait_until="networkidle")
            expecting_401["on"] = True
            page.get_by_label("Password").fill("definitely-wrong")
            page.get_by_role("button", name="Sign in").click()
            page.get_by_text("Incorrect username or password", exact=False).wait_for(timeout=10000)
            expecting_401["on"] = False
            check("login_wrong_password_rejected", True)
            page.get_by_label("Password").fill(ADMIN_PW)
            page.get_by_role("button", name="Sign in").click()
            page.get_by_role("button", name="Refresh analytics view and clear caches").wait_for(timeout=10000)
            check("login_success_unlocks_admin_tools", True)
            page.get_by_role("button", name="Refresh analytics view and clear caches").click()
            page.get_by_text("Analytics view refreshed", exact=False).wait_for(timeout=60000)
            check("admin_refresh_works", True)

            # 5. Export download returns a real file.
            page.goto(WEB + "/marketing", wait_until="networkidle")
            with page.expect_download(timeout=30000) as dl:
                page.get_by_role("link", name="Excel").first.click()
            path = dl.value.path()
            head = Path(path).read_bytes()[:2]
            check("export_xlsx_download_is_zip", head == b"PK", dl.value.suggested_filename)

            # 6. Responsive: no horizontal overflow on any page at any viewport; mobile menu opens.
            for name, w, h in [("desktop", 1440, 900), ("tablet", 768, 1024), ("mobile", 390, 844)]:
                page.set_viewport_size({"width": w, "height": h})
                bad = []
                for path_ in ("/", "/sales", "/marketing", "/data", "/segmentation"):
                    page.goto(WEB + path_, wait_until="networkidle")
                    page.wait_for_timeout(500)
                    if page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth"):
                        bad.append(path_)
                check(f"no_horizontal_overflow_{name}", not bad, ",".join(bad))
            page.get_by_role("button", name="Open navigation menu").click()
            page.get_by_role("button", name="Close navigation menu").wait_for(timeout=5000)
            check("mobile_menu_opens", True)

            browser.close()
    finally:
        for proc in (fe, be):
            proc.terminate()
            try:
                proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                proc.kill()

    check("no_page_errors", not results["page_errors"], "; ".join(results["page_errors"])[:200])
    # 3D context creation under software GL can log benign warnings; only real console errors count.
    check("no_console_errors", not results["console_errors"], "; ".join(results["console_errors"])[:300])
    out = ROOT / "reports" / "e2e_stack_results.json"
    out.write_text(json.dumps(results, indent=2), encoding="utf-8")
    failed = [k for k, v in results["checks"].items() if not v["passed"]]
    print(f"\n{len(results['checks']) - len(failed)}/{len(results['checks'])} checks passed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
