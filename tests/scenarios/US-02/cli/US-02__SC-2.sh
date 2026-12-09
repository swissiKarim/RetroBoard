#!/usr/bin/env bash
# scenario-id: US-02/SC-2
set -euo pipefail

cd "$(dirname "$0")/../../../.."

# ASB_SVC_PG_URL is http://pg:5432 — convert to postgres:// DSN
PG_URL="${ASB_SVC_PG_URL:-}"
if [ -n "$PG_URL" ]; then
  # Extract host:port from http://host:port
  HOSTPORT=$(echo "$PG_URL" | sed 's|http://||')
  export DATABASE_URL="postgresql://retroboard:retroboard@${HOSTPORT}/retroboard"
fi

echo "DATABASE_URL=$DATABASE_URL" >&2

# Install api deps if needed
if [ ! -d api/node_modules ]; then
  npm install >&2
fi

# Run prisma migrate deploy against the clean pg sidecar
cd api
npx prisma migrate deploy >&2
cd ..

printf '{"exit_code": 0}\n'
