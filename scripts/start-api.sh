#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

echo "==> Installing dependencies"
npm install

echo "==> Building api"
npm run build --workspace=api

# Construct DATABASE_URL from individual env vars if not already set
if [ -z "${DATABASE_URL:-}" ]; then
  export DATABASE_URL="postgresql://${DB_USER:-retroboard}:${DB_PASSWORD:-retroboard}@${DB_HOST:-pg}:${DB_PORT:-5432}/${DB_NAME:-retroboard}"
fi

echo "==> Waiting for PostgreSQL to be ready"
cd api
for i in $(seq 1 30); do
  if npx prisma migrate deploy 2>/dev/null; then
    echo "==> Prisma migrations deployed successfully"
    break
  fi
  echo "    Attempt $i/30 failed, retrying in 2s..."
  sleep 2
done
cd ..

echo "==> Starting api"
exec node api/dist/main.js
