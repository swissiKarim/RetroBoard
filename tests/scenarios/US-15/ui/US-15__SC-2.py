# scenario-id: US-15/SC-2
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

    # Navigate to the seed retro
    page.wait_for_selector('[data-testid^="retro-link-"]', timeout=10000)
    retro_link = page.locator('[data-testid^="retro-link-"]').first
    retro_href = retro_link.get_attribute("href")
    if retro_href:
        page.goto(f"{base_url}{retro_href}")
    else:
        retro_link.click()

    page.wait_for_load_state("networkidle")
    page.wait_for_selector('[data-testid="retro-page"]', timeout=10000)

    # Wait for the add-card form and type card content
    page.wait_for_selector('[data-testid="card-content"]', timeout=10000)
    page.fill('[data-testid="card-content"]', "It went well")

    # Submit the card
    page.click('[data-testid="card-submit"]')

    # Wait for card-list to be visible and the new card to appear
    page.wait_for_selector('[data-testid="card-list"]', timeout=10000)
    page.wait_for_selector('[data-testid="card-item"]', timeout=10000)

    visible = {
        "card-list": page.is_visible('[data-testid="card-list"]'),
    }

    screenshot(page, "US-15/SC-2")

    print(json.dumps({
        "title": page.title(),
        "url": page.url,
        "text": page.inner_text("body"),
        "visible": visible,
    }))
