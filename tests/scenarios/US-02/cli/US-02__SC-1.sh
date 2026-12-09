#!/usr/bin/env bash
# scenario-id: US-02/SC-1
set -euo pipefail

cd "$(dirname "$0")/../../../.."

SCHEMA="api/prisma/schema.prisma"

# Check required models
for model in User Team TeamMember Retro Card Group Vote Action; do
  if ! grep -q "^model ${model} " "$SCHEMA"; then
    echo "ERROR: model ${model} not found in schema" >&2
    exit 1
  fi
done

# Check required enums
for enum in RetroPhase RetroTemplate Role; do
  if ! grep -q "^enum ${enum} " "$SCHEMA"; then
    echo "ERROR: enum ${enum} not found in schema" >&2
    exit 1
  fi
done

# Check RetroPhase values
for val in COLLECT GROUP VOTE ACTIONS DONE; do
  if ! grep -q "$val" "$SCHEMA"; then
    echo "ERROR: RetroPhase value ${val} not found in schema" >&2
    exit 1
  fi
done

# Check RetroTemplate values
for val in START_STOP_CONTINUE MAD_SAD_GLAD FOUR_LS; do
  if ! grep -q "$val" "$SCHEMA"; then
    echo "ERROR: RetroTemplate value ${val} not found in schema" >&2
    exit 1
  fi
done

# Check Role values
for val in FACILITATOR PARTICIPANT ADMIN; do
  if ! grep -q "$val" "$SCHEMA"; then
    echo "ERROR: Role value ${val} not found in schema" >&2
    exit 1
  fi
done

printf '{"exit_code": 0}\n'
