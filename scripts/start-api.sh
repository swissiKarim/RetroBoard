#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

# Construct DATABASE_URL from individual env vars if not already set
if [ -z "${DATABASE_URL:-}" ]; then
  export DATABASE_URL="postgresql://${DB_USER:-retroboard}:${DB_PASSWORD:-retroboard}@${DB_HOST:-pg}:${DB_PORT:-5432}/${DB_NAME:-retroboard}"
fi

# Install deps and build only if not already done by the verify step
if [ ! -f "api/dist/main.js" ]; then
  echo "==> Installing dependencies"
  npm ci 2>/dev/null || npm install

  echo "==> Building api"
  npm run build --workspace=api
else
  echo "==> dist already built by verify step, skipping install+build"
fi

echo "==> Waiting for PostgreSQL and running Prisma migrations"
cd api
for i in $(seq 1 60); do
  if npx prisma migrate deploy 2>/dev/null; then
    echo "==> Prisma migrations deployed successfully"
    break
  fi
  if [ "$i" -eq 60 ]; then
    echo "ERROR: prisma migrate deploy failed after 60 attempts"
    exit 1
  fi
  echo "    Attempt $i/60 failed, retrying in 1s..."
  sleep 1
done
cd ..

echo "==> Starting api"
exec node api/dist/main.js
