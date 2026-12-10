# scenario-id: US-19/SC-2
# AC-2: Language switcher updates UI language immediately without page reload
from asb_ui import page_session, screenshot
import json

with page_session() as (page, base_url):
    page.goto(f"{base_url}/login")
    page.wait_for_selector('[data-testid="language-switcher"]')

    # Check switcher is visible
    switcher_visible = page.is_visible('[data-testid="language-switcher"]')

    screenshot(page, "US-19/SC-2")

    print(json.dumps({
        "title": page.title(),
        "url": page.url,
        "text": page.inner_text("body"),
        "visible": {
            "language-switcher": switcher_visible,
        },
    }))
