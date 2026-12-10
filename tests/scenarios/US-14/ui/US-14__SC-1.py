# scenario-id: US-14/SC-1
from asb_ui import page_session, screenshot
import json
import os

API_BASE = os.environ.get("ASB_SVC_API_URL", "http://127.0.0.1:3000")

with page_session() as (page, base_url):
    # Login as seed user
    page.goto(f"{base_url}/login")
    page.wait_for_load_state("networkidle")
    page.fill('[data-testid="login-email"]', "seed@test.com")
    page.fill('[data-testid="login-password"]', "SeedPass123!")
    page.click('[data-testid="login-submit"]')
    page.wait_for_url(f"{base_url}/dashboard", timeout=10000)
    page.wait_for_load_state("networkidle")

    visible = {
        "team-list": page.is_visible('[data-testid="team-list"]'),
    }

    screenshot(page, "US-14/SC-1")

    print(json.dumps({
        "title": page.title(),
        "url": page.url,
        "text": page.inner_text("body"),
        "visible": visible,
    }))
