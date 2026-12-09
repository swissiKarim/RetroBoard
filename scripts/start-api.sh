#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

echo "==> Installing dependencies"
npm install

echo "==> Building api"
npm run build --workspace=api

echo "==> Starting api"
exec node api/dist/main.js
