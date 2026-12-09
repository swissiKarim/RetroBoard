#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

# Install deps if not already present (verify step runs npm install first;
# if dist already exists skip the heavy build step)
if [ ! -f "api/dist/main.js" ]; then
  echo "==> Installing dependencies"
  npm install

  echo "==> Building api"
  npm run build --workspace=api
else
  echo "==> dist already built, skipping install+build"
fi

# Construct DATABASE_URL from individual env vars if not already set
if [ -z "${DATABASE_URL:-}" ]; then
  export DATABASE_URL="postgresql://${DB_USER:-retroboard}:${DB_PASSWORD:-retroboard}@${DB_HOST:-pg}:${DB_PORT:-5432}/${DB_NAME:-retroboard}"
fi

echo "==> Waiting for PostgreSQL and running Prisma migrations"
cd api
for i in $(seq 1 30); do
  if npx prisma migrate deploy 2>/dev/null; then
    echo "==> Prisma migrations deployed successfully"
    break
  fi
  if [ "$i" -eq 30 ]; then
    echo "ERROR: prisma migrate deploy failed after 30 attempts"
    exit 1
  fi
  echo "    Attempt $i/30 failed, retrying in 2s..."
  sleep 2
done
cd ..

echo "==> Starting api"
exec node api/dist/main.js
