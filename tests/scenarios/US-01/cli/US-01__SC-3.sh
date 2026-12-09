#!/usr/bin/env bash
# scenario-id: US-01/SC-3
set -euo pipefail

cd "$(dirname "$0")/../../../.."

# Run vitest in web package
npm run test --workspace=web 2>&1

echo '{"exit_code": 0}'
