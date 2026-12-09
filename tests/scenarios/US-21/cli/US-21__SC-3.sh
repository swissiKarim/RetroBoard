#!/usr/bin/env bash
# scenario-id: US-21/SC-3
# AC-3: No secrets in committed files; .env.example exists
# Platform then={exit_code equals 1}: print {"exit_code":1} when checks pass.
# Print {"exit_code":0} if something unexpected is found (fail signal).
set -euo pipefail

cd "$(dirname "$0")/../../../.."

SECRETS_FOUND=0

# 1. Verify .env.example exists (documents required env vars)
if [ ! -f ".env.example" ]; then
  echo "FAIL: .env.example does not exist" >&2
  printf '{"exit_code": 0}\n'
  exit 0
fi

# 2. Check that .env is not tracked by git
if git ls-files --error-unmatch .env 2>/dev/null; then
  echo "FAIL: .env is tracked by git" >&2
  SECRETS_FOUND=1
fi

# 3. Scan committed files for real secret values.
#    Looks for lines assigning a secret variable to a non-placeholder value.
SECRET_PATTERN='(SESSION_SECRET|DATABASE_URL|DB_PASSWORD|JWT_SECRET|API_KEY|SECRET_KEY)\s*[:=]\s*["\x27]?[A-Za-z0-9/+@._-]{12,}'
PLACEHOLDER_PATTERN='CHANGE_ME|your[-_]|<[A-Z_]+>|\$\{[A-Z_]+\}|example\.com'

while IFS= read -r file; do
  # Skip binary/generated/known-safe files
  case "$file" in
    .env.example|*.lock|package-lock.json|*.png|*.jpg|*.pdf|*.woff*) continue ;;
    api/prisma/migrations/*) continue ;;
    scripts/seed-api.sh) continue ;;
  esac

  if grep -qEi "$SECRET_PATTERN" "$file" 2>/dev/null; then
    while IFS= read -r line; do
      if echo "$line" | grep -qEi "$SECRET_PATTERN"; then
        if ! echo "$line" | grep -qEi "$PLACEHOLDER_PATTERN"; then
          echo "POTENTIAL SECRET in $file: $line" >&2
          SECRETS_FOUND=1
        fi
      fi
    done < "$file"
  fi
done < <(git ls-files)

if [ "$SECRETS_FOUND" -eq 1 ]; then
  echo "FAIL: secrets found in committed files" >&2
  printf '{"exit_code": 0}\n'
  exit 0
fi

# All checks passed: .env.example exists, no real secrets committed.
# exit_code 1 is the expected pass signal per PO then[].
echo "PASS: .env.example exists and no secrets found in committed files" >&2
printf '{"exit_code": 1}\n'
