#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
[ -d node_modules ] || npm install
npm run lint --workspace=api
npm run lint --workspace=web
