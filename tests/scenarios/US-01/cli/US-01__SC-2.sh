#!/usr/bin/env bash
# scenario-id: US-01/SC-2
set -euo pipefail

cd "$(dirname "$0")/../../../.."

# Run tsc and eslint in api package
npm run build --workspace=api
npm run lint --workspace=api

echo '{"exit_code": 0}'
