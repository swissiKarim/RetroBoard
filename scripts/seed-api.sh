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
