# scenario-id: US-14/SC-2
from asb_ui import page_session, screenshot
import json

with page_session() as (page, base_url):
    # Login as seed user
    page.goto(f"{base_url}/login")
    page.wait_for_load_state("networkidle")
    page.fill('[data-testid="login-email"]', "seed@test.com")
    page.fill('[data-testid="login-password"]', "SeedPass123!")
    page.click('[data-testid="login-submit"]')
    page.wait_for_url(f"{base_url}/dashboard", timeout=10000)
    page.wait_for_load_state("networkidle")

    # Wait for retro list to populate and find the first retro link
    page.wait_for_selector('[data-testid^="retro-link-"]', timeout=10000)
    retro_link = page.locator('[data-testid^="retro-link-"]').first
    retro_href = retro_link.get_attribute("href")

    # Navigate directly to the retro URL
    if retro_href:
        page.goto(f"{base_url}{retro_href}")
    else:
        retro_link.click()

    page.wait_for_load_state("networkidle")
    # Wait for retro page to render
    page.wait_for_selector('[data-testid="retro-page"]', timeout=10000)

    visible = {
        "card-list": page.is_visible('[data-testid="card-list"]'),
        "add-card-btn": page.is_visible('[data-testid="add-card-btn"]'),
    }

    screenshot(page, "US-14/SC-2")

    print(json.dumps({
        "title": page.title(),
        "url": page.url,
        "text": page.inner_text("body"),
        "visible": visible,
    }))
