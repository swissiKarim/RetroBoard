#!/usr/bin/env bash
# Seed script: register seed users and promote admin via internal endpoint
set -euo pipefail

API_URL="${ASB_SVC_API_URL:-http://127.0.0.1:3000}"
SEED_SECRET="${INTERNAL_SEED_SECRET:-retroboard-seed-secret}"

echo "==> Seed: testing register endpoint at $API_URL"
RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/register" \
  -H 'Content-Type: application/json' \
  -d '{"email":"seed@test.com","password":"SeedPass123!"}')

HTTP_CODE=$(echo "$RESPONSE" | tail -1)
BODY=$(echo "$RESPONSE" | head -1)

echo "Register status: $HTTP_CODE"
echo "Register body: $BODY"

if [ "$HTTP_CODE" = "201" ] || [ "$HTTP_CODE" = "409" ]; then
  echo "==> Seed: register endpoint working correctly"
else
  echo "==> Seed: WARNING - register returned unexpected status $HTTP_CODE"
fi

# Register admin user (email: admin@retroboard.test, password: AdminSeed123!)
echo "==> Seed: registering admin user"
ADMIN_RESP=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/register" \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@retroboard.test","password":"AdminSeed123!"}')

ADMIN_CODE=$(echo "$ADMIN_RESP" | tail -1)
ADMIN_BODY=$(echo "$ADMIN_RESP" | head -1)
echo "Admin register status: $ADMIN_CODE"
echo "Admin register body: $ADMIN_BODY"

# Promote admin@retroboard.test to ADMIN role via internal endpoint
echo "==> Seed: promoting admin@retroboard.test to ADMIN role"
PROMOTE_RESP=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/internal/promote-admin" \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"admin@retroboard.test\",\"secret\":\"$SEED_SECRET\"}")

PROMOTE_CODE=$(echo "$PROMOTE_RESP" | tail -1)
PROMOTE_BODY=$(echo "$PROMOTE_RESP" | head -1)
echo "Promote status: $PROMOTE_CODE"
echo "Promote body: $PROMOTE_BODY"

if [ "$PROMOTE_CODE" = "200" ]; then
  echo "==> Seed: admin promoted successfully"
else
  echo "==> Seed: WARNING - promote returned status $PROMOTE_CODE"
fi

# ---------------------------------------------------------------------------
# Create a seed team and retro so UI scenarios can find them
# ---------------------------------------------------------------------------
echo "==> Seed: logging in as seed@test.com to create team and retro"
LOGIN_RESP=$(curl -s -c /tmp/seed-cookies.txt -w "\n%{http_code}" -X POST "$API_URL/auth/login" \
  -H 'Content-Type: application/json' \
  -d '{"email":"seed@test.com","password":"SeedPass123!"}')
LOGIN_CODE=$(echo "$LOGIN_RESP" | tail -1)
echo "Login status: $LOGIN_CODE"

if [ "$LOGIN_CODE" = "200" ]; then
  # Get CSRF token
  CSRF_RESP=$(curl -s -b /tmp/seed-cookies.txt -c /tmp/seed-cookies.txt "$API_URL/auth/csrf-token")
  CSRF_TOKEN=$(echo "$CSRF_RESP" | sed 's/.*"csrfToken":"\([^"]*\)".*/\1/')
  echo "CSRF token: $CSRF_TOKEN"

  # Create team
  TEAM_RESP=$(curl -s -b /tmp/seed-cookies.txt -c /tmp/seed-cookies.txt -w "\n%{http_code}" \
    -X POST "$API_URL/teams" \
    -H 'Content-Type: application/json' \
    -H "x-csrf-token: $CSRF_TOKEN" \
    -d '{"name":"Seed Team"}')
  TEAM_CODE=$(echo "$TEAM_RESP" | tail -1)
  TEAM_BODY=$(echo "$TEAM_RESP" | head -1)
  echo "Create team status: $TEAM_CODE"
  echo "Create team body: $TEAM_BODY"

  if [ "$TEAM_CODE" = "201" ]; then
    TEAM_ID=$(echo "$TEAM_BODY" | sed 's/.*"id":"\([^"]*\)".*/\1/')
    echo "Team ID: $TEAM_ID"

    # Refresh CSRF token before next mutating request
    CSRF_RESP2=$(curl -s -b /tmp/seed-cookies.txt -c /tmp/seed-cookies.txt "$API_URL/auth/csrf-token")
    CSRF_TOKEN2=$(echo "$CSRF_RESP2" | sed 's/.*"csrfToken":"\([^"]*\)".*/\1/')

    # Create retro in that team
    RETRO_RESP=$(curl -s -b /tmp/seed-cookies.txt -c /tmp/seed-cookies.txt -w "\n%{http_code}" \
      -X POST "$API_URL/retros" \
      -H 'Content-Type: application/json' \
      -H "x-csrf-token: $CSRF_TOKEN2" \
      -d "{\"title\":\"Seed Retro\",\"template\":\"START_STOP_CONTINUE\",\"teamId\":\"$TEAM_ID\"}")
    RETRO_CODE=$(echo "$RETRO_RESP" | tail -1)
    RETRO_BODY=$(echo "$RETRO_RESP" | head -1)
    echo "Create retro status: $RETRO_CODE"
    echo "Create retro body: $RETRO_BODY"

    if [ "$RETRO_CODE" = "201" ]; then
      RETRO_ID=$(echo "$RETRO_BODY" | sed 's/.*"id":"\([^"]*\)".*/\1/')
      echo "Retro ID: $RETRO_ID"

      # Advance retro through COLLECT → GROUP → VOTE phases so UI vote scenarios work

      # Phase 1: COLLECT → GROUP
      CSRF_RESP3=$(curl -s -b /tmp/seed-cookies.txt -c /tmp/seed-cookies.txt "$API_URL/auth/csrf-token")
      CSRF_TOKEN3=$(echo "$CSRF_RESP3" | sed 's/.*"csrfToken":"\([^"]*\)".*/\1/')
      PHASE_RESP=$(curl -s -b /tmp/seed-cookies.txt -c /tmp/seed-cookies.txt -w "\n%{http_code}" \
        -X POST "$API_URL/retros/$RETRO_ID/phase" \
        -H 'Content-Type: application/json' \
        -H "x-csrf-token: $CSRF_TOKEN3" \
        -d '{}')
      PHASE_CODE=$(echo "$PHASE_RESP" | tail -1)
      echo "Advance to GROUP status: $PHASE_CODE"

      # Create a group in GROUP phase
      CSRF_RESP4=$(curl -s -b /tmp/seed-cookies.txt -c /tmp/seed-cookies.txt "$API_URL/auth/csrf-token")
      CSRF_TOKEN4=$(echo "$CSRF_RESP4" | sed 's/.*"csrfToken":"\([^"]*\)".*/\1/')
      GROUP_RESP=$(curl -s -b /tmp/seed-cookies.txt -c /tmp/seed-cookies.txt -w "\n%{http_code}" \
        -X POST "$API_URL/retros/$RETRO_ID/groups" \
        -H 'Content-Type: application/json' \
        -H "x-csrf-token: $CSRF_TOKEN4" \
        -d '{"title":"Seed Group"}')
      GROUP_CODE=$(echo "$GROUP_RESP" | tail -1)
      echo "Create group status: $GROUP_CODE"

      # Phase 2: GROUP → VOTE
      CSRF_RESP5=$(curl -s -b /tmp/seed-cookies.txt -c /tmp/seed-cookies.txt "$API_URL/auth/csrf-token")
      CSRF_TOKEN5=$(echo "$CSRF_RESP5" | sed 's/.*"csrfToken":"\([^"]*\)".*/\1/')
      PHASE_RESP2=$(curl -s -b /tmp/seed-cookies.txt -c /tmp/seed-cookies.txt -w "\n%{http_code}" \
        -X POST "$API_URL/retros/$RETRO_ID/phase" \
        -H 'Content-Type: application/json' \
        -H "x-csrf-token: $CSRF_TOKEN5" \
        -d '{}')
      PHASE_CODE2=$(echo "$PHASE_RESP2" | tail -1)
      echo "Advance to VOTE status: $PHASE_CODE2"
    else
      echo "==> Seed: WARNING - create retro returned $RETRO_CODE, skipping phase advance"
    fi
  else
    echo "==> Seed: WARNING - create team returned $TEAM_CODE, skipping retro creation"
  fi
else
  echo "==> Seed: WARNING - login returned $LOGIN_CODE, skipping team/retro creation"
fi

# Clean up cookie jar
rm -f /tmp/seed-cookies.txt
