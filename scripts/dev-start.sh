#!/usr/bin/env bash
# What `devctl up track-internship` runs for the app service (see devhub.json).
#
# The database container and this process start together, so the server is
# not ready the instant the command runs: this waits for it, makes sure the
# two databases exist (track and track_test), applies the migrations, then
# hands the process to the dev server. Any failure stops here with a clear
# message rather than leaving a server that answers but cannot read its data.
set -euo pipefail

DB_PORT="${1:?port de la base attendu}"
FRONT_PORT="${2:?port du front attendu}"

export DATABASE_URL="postgresql://track:track@127.0.0.1:${DB_PORT}/track?schema=public"
export TEST_DATABASE_URL="postgresql://track:track@127.0.0.1:${DB_PORT}/track_test?schema=public"

echo "Attente de PostgreSQL sur le port ${DB_PORT}..."
for _ in $(seq 1 60); do
  # pg_isready opens and closes a connection, which the server logs; it
  # answers yes once it accepts sessions, after any recovery has finished.
  if docker exec track-internship-db pg_isready -h 127.0.0.1 -U track -d track >/dev/null 2>&1; then
    break
  fi
  sleep 1
done
if ! docker exec track-internship-db pg_isready -h 127.0.0.1 -U track -d track >/dev/null 2>&1; then
  echo "PostgreSQL ne répond pas sur 127.0.0.1:${DB_PORT} (devctl logs track-internship db)." >&2
  exit 1
fi

node scripts/ensure-dev-database.mjs
npx prisma migrate deploy

exec npm run dev -- --port "${FRONT_PORT}"
