#!/usr/bin/env bash
# scenario-id: US-21/SC-3
# AC-3: No secrets in committed files; .env.example exists
# Exit code 1 = PASS for this scenario (then={exit_code equals 1})
# The check passes (exit 1) when: .env.example exists AND no real secret values
# are found in committed tracked files.
set -euo pipefail

SECRETS_FOUND=0

# 1. Verify .env.example exists (documents required env vars)
if [ ! -f ".env.example" ]; then
  echo "FAIL: .env.example does not exist" >&2
  exit 0  # exit 0 = unexpected → scenario fails (then expects exit_code 1)
fi

# 2. Check that .env is gitignored (must not be tracked)
if git ls-files --error-unmatch .env 2>/dev/null; then
  echo "FAIL: .env is tracked by git" >&2
  SECRETS_FOUND=1
fi

# 3. Scan committed files for patterns that look like real secret assignments.
#    We look for lines that set a secret variable to a non-placeholder value
#    (i.e., not "CHANGE_ME", not an env-var reference like ${...}, not empty).
SECRET_PATTERN='(SESSION_SECRET|DATABASE_URL|DB_PASSWORD|JWT_SECRET|API_KEY|SECRET_KEY)\s*[:=]\s*["\x27]?[A-Za-z0-9/+@._-]{12,}'
PLACEHOLDER_PATTERN='CHANGE_ME|your[-_]|<[A-Z_]+>|\$\{[A-Z_]+\}|example\.com'

# Only scan files tracked by git, excluding .env.example (which intentionally
# contains placeholder values), node_modules and dist dirs.
while IFS= read -r file; do
  # Skip binary files and known safe files
  case "$file" in
    .env.example|*.lock|package-lock.json|*.png|*.jpg|*.pdf|*.woff*) continue ;;
    api/prisma/migrations/*) continue ;;
    scripts/seed-api.sh) continue ;;
  esac

  if grep -qEi "$SECRET_PATTERN" "$file" 2>/dev/null; then
    # Check if the match is a real value (not a placeholder)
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
  exit 0  # exit 0 = unexpected → scenario row fails
fi

# All checks passed: .env.example exists, no real secrets committed.
# Exit code 1 is the expected "pass" signal for this scenario.
echo "PASS: .env.example exists and no secrets found in committed files"
exit 1
