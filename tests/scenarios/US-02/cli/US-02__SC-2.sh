#!/usr/bin/env bash
# scenario-id: US-02/SC-2
set -euo pipefail

cd "$(dirname "$0")/../../../.."

# DATABASE_URL is set by the contract seed/env pointing at the pg sidecar
# ASB_SVC_PG_URL is http://pg:5432 — we convert to a postgres:// DSN
PG_URL="${ASB_SVC_PG_URL:-}"
if [ -n "$PG_URL" ]; then
  # Extract host and port from http://host:port
  PG_HOST=$(echo "$PG_URL" | sed 's|http://||' | cut -d: -f1)
  PG_PORT=$(echo "$PG_URL" | sed 's|http://||' | cut -d: -f2)
  export DATABASE_URL="postgresql://retroboard:retroboard@${PG_HOST}:${PG_PORT}/retroboard"
fi

# Install api deps if needed
if [ ! -d api/node_modules ]; then
  npm install --workspace=api >&2 || npm install >&2
fi

# Run prisma migrate deploy
cd api
npx prisma migrate deploy >&2
cd ..

printf '{"exit_code": 0}\n'
