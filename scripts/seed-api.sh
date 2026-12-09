#!/usr/bin/env bash
# Seed script: verify that /auth/register works against the running api
set -euo pipefail

API_URL="${ASB_SVC_API_URL:-http://127.0.0.1:3000}"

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
