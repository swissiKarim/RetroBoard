# scenario-id: US-13/SC-3
from asb_ui import page_session, screenshot
import json

with page_session() as (page, base_url):
    page.goto(f"{base_url}/register")
    page.wait_for_load_state("networkidle")

    visible = {
        "register-email": page.is_visible('[data-testid="register-email"]'),
        "register-password": page.is_visible('[data-testid="register-password"]'),
        "register-submit": page.is_visible('[data-testid="register-submit"]'),
    }

    screenshot(page, "US-13/SC-3")

    print(json.dumps({
        "title": page.title(),
        "url": page.url,
        "text": page.inner_text("body"),
        "visible": visible,
    }))
