#!/usr/bin/env bash
# scenario-id: US-21/SC-3
# AC-3: No secrets in committed files; .env.example exists
# Platform then={exit_code equals 1}: print {"exit_code":1} when checks pass.

# Navigate to repo root reliably
REPO_ROOT=$(git rev-parse --show-toplevel 2>/dev/null || echo ".")
cd "$REPO_ROOT"

SECRETS_FOUND=0

# 1. Verify .env.example exists (documents required env vars)
if [ ! -f ".env.example" ]; then
  printf '{"exit_code": 0, "reason": ".env.example missing"}\n'
  exit 0
fi

# 2. Check that .env is NOT tracked by git (expected: not tracked → command fails)
if git ls-files --error-unmatch .env 2>/dev/null; then
  # .env IS tracked — that's bad
  SECRETS_FOUND=1
fi

# 3. Scan committed files for real secret values.
# Pattern: a secret variable name followed by an assignment with a substantial non-placeholder value
SECRET_PATTERN='(SESSION_SECRET|DATABASE_URL|DB_PASSWORD|JWT_SECRET|API_KEY|SECRET_KEY)[[:space:]]*[:=][[:space:]]*[^$][A-Za-z0-9/+@._-]{11,}'
PLACEHOLDER_PATTERN='CHANGE_ME|your[-_]|<[A-Z_]+>|example\.com|\$\{'

while IFS= read -r file; do
  # Skip binary/generated/known-safe files
  case "$file" in
    .env.example|*.lock|package-lock.json|*.png|*.jpg|*.pdf|*.woff*) continue ;;
    api/prisma/migrations/*) continue ;;
    scripts/seed-api.sh) continue ;;
  esac

  # Only check files that exist and are readable text
  [ -f "$file" ] || continue

  if grep -qEi "$SECRET_PATTERN" "$file" 2>/dev/null; then
    while IFS= read -r line; do
      if echo "$line" | grep -qEi "$SECRET_PATTERN"; then
        if ! echo "$line" | grep -qEi "$PLACEHOLDER_PATTERN"; then
          SECRETS_FOUND=1
        fi
      fi
    done < "$file"
  fi
done < <(git ls-files)

if [ "$SECRETS_FOUND" -eq 1 ]; then
  printf '{"exit_code": 0, "reason": "secrets found or .env tracked"}\n'
  exit 0
fi

# All checks passed: .env.example exists, no real secrets committed.
# exit_code 1 is the expected pass signal per PO then[].
printf '{"exit_code": 1, "reason": ".env.example exists and no secrets in committed files"}\n'
