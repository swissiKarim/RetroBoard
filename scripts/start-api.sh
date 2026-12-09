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

echo "==> DATABASE_URL set to: ${DATABASE_URL//:*@/:***@}"

echo "==> Running Prisma migrations"
cd api
# Retry migrate deploy up to 5 times in case DB is still initialising
for i in 1 2 3 4 5; do
  if npx prisma migrate deploy; then
    echo "==> Migrations succeeded"
    break
  else
    echo "==> Migration attempt $i failed, retrying in 3s..."
    sleep 3
  fi
done
cd ..

echo "==> Starting api"
exec node api/dist/main.js
