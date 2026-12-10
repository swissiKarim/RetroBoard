# scenario-id: US-19/SC-3
# AC-3: Language switcher has data-testid language-switcher
from asb_ui import page_session, screenshot
import json

with page_session() as (page, base_url):
    page.goto(f"{base_url}/login")
    page.wait_for_selector('[data-testid="language-switcher"]')

    switcher_visible = page.is_visible('[data-testid="language-switcher"]')

    # Click the language switcher (DE button) as per interactions
    if switcher_visible:
        page.click('[data-testid="language-switcher"]')

    screenshot(page, "US-19/SC-3")

    print(json.dumps({
        "title": page.title(),
        "url": page.url,
        "text": page.inner_text("body"),
        "visible": {
            "language-switcher": switcher_visible,
        },
    }))
