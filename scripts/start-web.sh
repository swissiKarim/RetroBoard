#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

echo "==> Installing dependencies"
if [ "${AGENTFORGE_DEPS_INSTALLED:-}" != "1" ]; then
  npm ci --prefer-offline || npm install
fi

echo "==> Building web"
# VITE_API_BASE is baked in at build time; default to same-host /api for local dev,
# but in the verify sandbox the API process runs on 127.0.0.1:3000.
export VITE_API_BASE="${VITE_API_BASE:-http://127.0.0.1:3000}"
npm run build --workspace=web

echo "==> Starting web preview on port 5173"
exec npm run preview --workspace=web
