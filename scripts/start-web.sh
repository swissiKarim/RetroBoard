#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

echo "==> Installing dependencies"
if [ "${AGENTFORGE_DEPS_INSTALLED:-}" != "1" ]; then
  npm ci --prefer-offline || npm install
fi

echo "==> Building web"
npm run build --workspace=web

echo "==> Starting web preview on port 5173"
exec npm run preview --workspace=web
