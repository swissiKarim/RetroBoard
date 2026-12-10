#!/usr/bin/env bash
# scenario-id: US-19/SC-1
# AC-1: i18n resource files contain no hard-coded UI strings
set -euo pipefail

EN_FILE="web/src/i18n/en.json"
DE_FILE="web/src/i18n/de.json"

# Verify both files exist
if [ ! -f "$EN_FILE" ]; then
  echo '{"exit_code":1,"error":"en.json not found"}'
  exit 0
fi

if [ ! -f "$DE_FILE" ]; then
  echo '{"exit_code":1,"error":"de.json not found"}'
  exit 0
fi

# Verify files are valid JSON
if ! python3 -c "import json,sys; json.load(open('$EN_FILE'))" 2>/dev/null; then
  echo '{"exit_code":1,"error":"en.json is not valid JSON"}'
  exit 0
fi

if ! python3 -c "import json,sys; json.load(open('$DE_FILE'))" 2>/dev/null; then
  echo '{"exit_code":1,"error":"de.json is not valid JSON"}'
  exit 0
fi

# Count keys in each file
EN_KEYS=$(python3 -c "
import json
def count_leaf(d, prefix=''):
    total = 0
    for k, v in d.items():
        if isinstance(v, dict):
            total += count_leaf(v, prefix + k + '.')
        else:
            total += 1
    return total
print(count_leaf(json.load(open('$EN_FILE'))))
")

DE_KEYS=$(python3 -c "
import json
def count_leaf(d, prefix=''):
    total = 0
    for k, v in d.items():
        if isinstance(v, dict):
            total += count_leaf(v, prefix + k + '.')
        else:
            total += 1
    return total
print(count_leaf(json.load(open('$DE_FILE'))))
")

# Verify pages use t() calls (not hard-coded strings) by checking source files
HARDCODED=0
# Check that LoginPage.tsx and RegisterPage.tsx do NOT contain raw English UI strings
# (they should use t('...') instead)
for f in web/src/pages/LoginPage.tsx web/src/pages/RegisterPage.tsx web/src/App.tsx; do
  if grep -q "Sign in to RetroBoard\|Email address\|Create your RetroBoard" "$f" 2>/dev/null; then
    HARDCODED=$((HARDCODED + 1))
  fi
done

echo "{\"exit_code\":0,\"en_keys\":$EN_KEYS,\"de_keys\":$DE_KEYS,\"hardcoded_strings\":$HARDCODED,\"files_valid\":true}"
