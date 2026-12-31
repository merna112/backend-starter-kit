#!/bin/sh
set -e
# Production path: apply committed migrations before starting, so a fresh
# `docker compose up` creates the schema instead of crashing on first query.
if [ -n "$DATABASE_URL" ]; then
  echo "entrypoint: applying database migrations (prisma migrate deploy)"
  npx prisma migrate deploy
  if [ "$SEED_ON_START" = "1" ]; then
    echo "entrypoint: seeding RBAC + admin (SEED_ON_START=1)"
    node prisma/seed.mjs
  fi
fi
exec "$@"
