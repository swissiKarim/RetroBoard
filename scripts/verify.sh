#!/usr/bin/env bash
set -euo pipefail

echo "==> npm install"
npm install

echo "==> npm run build"
npm run build

echo "==> npm run lint"
npm run lint

echo "==> npm test"
npm test
