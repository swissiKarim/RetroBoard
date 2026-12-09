#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

# Construct DATABASE_URL from individual env vars if not already set
if [ -z "${DATABASE_URL:-}" ]; then
  export DATABASE_URL="postgresql://${DB_USER:-retroboard}:${DB_PASSWORD:-retroboard}@${DB_HOST:-pg}:${DB_PORT:-5432}/${DB_NAME:-retroboard}"
fi

echo "==> Installing dependencies"
npm ci --prefer-offline 2>/dev/null || npm install

echo "==> Generating Prisma client"
npm run build --workspace=api

echo "==> Waiting for PostgreSQL and running Prisma migrations"
cd api
for i in $(seq 1 60); do
  if npx prisma migrate deploy; then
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
