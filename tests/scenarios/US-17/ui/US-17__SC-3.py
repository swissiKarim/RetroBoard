# scenario-id: US-17/SC-3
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

    # Navigate to the vote-phase retro
    page.wait_for_selector('[data-testid^="retro-link-"]', timeout=10000)
    retro_link = page.locator('[data-testid^="retro-link-"]').first
    retro_href = retro_link.get_attribute("href")
    if retro_href:
        page.goto(f"{base_url}{retro_href}")
    else:
        retro_link.click()

    page.wait_for_load_state("networkidle")
    page.wait_for_selector('[data-testid="retro-page"]', timeout=10000)

    # Wait for VOTE phase elements with correct data-testids
    page.wait_for_selector('[data-testid="vote-btn-plus"]', timeout=10000)
    page.wait_for_selector('[data-testid="vote-btn-minus"]', timeout=10000)
    page.wait_for_selector('[data-testid="remaining-votes"]', timeout=10000)

    visible = {
        "vote-btn-plus": page.is_visible('[data-testid="vote-btn-plus"]'),
        "vote-btn-minus": page.is_visible('[data-testid="vote-btn-minus"]'),
        "remaining-votes": page.is_visible('[data-testid="remaining-votes"]'),
    }

    screenshot(page, "US-17/SC-3")

    print(json.dumps({
        "title": page.title(),
        "url": page.url,
        "text": page.inner_text("body"),
        "visible": visible,
    }))
