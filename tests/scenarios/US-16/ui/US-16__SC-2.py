# scenario-id: US-16/SC-2
from asb_ui import page_session, screenshot
import json
import os

API_BASE = os.environ.get("ASB_SVC_API_URL", "http://127.0.0.1:3000")

with page_session() as (page, base_url):
    # Login as seed user via UI (sets session cookie in browser context)
    page.goto(f"{base_url}/login")
    page.wait_for_load_state("networkidle")
    page.fill('[data-testid="login-email"]', "seed@test.com")
    page.fill('[data-testid="login-password"]', "SeedPass123!")
    page.click('[data-testid="login-submit"]')
    page.wait_for_url(f"{base_url}/dashboard", timeout=10000)
    page.wait_for_load_state("networkidle")

    # Use Playwright's API request context (shares cookies with browser) to find GROUP retro
    retros_resp = page.request.get(f"{API_BASE}/retros")
    retros = retros_resp.json() if retros_resp.ok else []

    retro_id = None
    for retro in retros:
        if retro.get("phase") == "GROUP" or "Group Phase" in retro.get("title", ""):
            retro_id = retro["id"]
            break
    if not retro_id and retros:
        retro_id = retros[0]["id"]

    if retro_id:
        page.goto(f"{base_url}/retros/{retro_id}")
        page.wait_for_load_state("networkidle")
        page.wait_for_selector('[data-testid="retro-page"]', timeout=10000)
        page.wait_for_timeout(2000)

    # Click the create-group-btn (AC-2 interaction)
    page.wait_for_selector('[data-testid="create-group-btn"]', timeout=8000)
    page.click('[data-testid="create-group-btn"]')
    page.wait_for_timeout(500)

    visible = {
        "group-title-input": page.is_visible('[data-testid="group-title-input"]'),
    }

    screenshot(page, "US-16/SC-2")

    print(json.dumps({
        "title": page.title(),
        "url": page.url,
        "text": page.inner_text("body"),
        "visible": visible,
    }))
