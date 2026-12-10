# scenario-id: US-17/SC-2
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
    page.wait_for_selector('[data-testid="remaining-votes"]', timeout=10000)

    # Exhaust all 5 votes by clicking +Vote repeatedly (seed retro is in VOTE phase with groups)
    # Click +Vote up to 6 times; the 6th click should trigger the quota-exceeded message
    for _ in range(6):
        plus_btn = page.locator('[data-testid="vote-btn-plus"]').first
        if plus_btn.is_visible() and not plus_btn.is_disabled():
            plus_btn.click()
            page.wait_for_timeout(400)
        else:
            break

    # After quota exhausted, vote-quota-msg should be visible
    page.wait_for_selector('[data-testid="vote-quota-msg"]', timeout=8000)

    visible = {
        "vote-quota-msg": page.is_visible('[data-testid="vote-quota-msg"]'),
    }

    screenshot(page, "US-17/SC-2")

    print(json.dumps({
        "title": page.title(),
        "url": page.url,
        "text": page.inner_text("body"),
        "visible": visible,
    }))
