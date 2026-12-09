#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
[ -d node_modules ] || npm install
# Generate Prisma client before running tests (no DB needed for generation)
cd api && npx prisma generate >&2 && cd ..
npm run test --workspace=api
npm run test --workspace=web
