#!/usr/bin/env bash
# scenario-id: US-01/SC-2
set -euo pipefail

cd "$(dirname "$0")/../../../.."

# Run tsc (via build) and eslint in api package - redirect all output to stderr
npm run build --workspace=api >&2
npm run lint --workspace=api >&2

printf '{"exit_code": 0}\n'
