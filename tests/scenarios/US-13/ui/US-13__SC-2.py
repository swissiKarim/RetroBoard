# scenario-id: US-13/SC-2
from asb_ui import page_session, screenshot
import json

with page_session() as (page, base_url):
    page.goto(f"{base_url}/login")
    page.wait_for_load_state("networkidle")

    visible = {
        "login-email": page.is_visible('[data-testid="login-email"]'),
        "login-password": page.is_visible('[data-testid="login-password"]'),
        "login-submit": page.is_visible('[data-testid="login-submit"]'),
    }

    screenshot(page, "US-13/SC-2")

    print(json.dumps({
        "title": page.title(),
        "url": page.url,
        "text": page.inner_text("body"),
        "visible": visible,
    }))
