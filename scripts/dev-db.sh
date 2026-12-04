#!/bin/sh
# Runs the PostgreSQL container of the devctl project (see devhub.json).
#
# It lives as long as devctl keeps this service: stopping the project signals
# this shell, which then stops the server and removes the container. The data
# is in the named volume, not in the container, so nothing is lost.
#
#   scripts/dev-db.sh <db port>
set -eu

PORT="${1:?port de la base attendu}"

cleanup() {
  docker stop -t 20 track-internship-db >/dev/null 2>&1 || true
  docker rm -f track-internship-db >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM

# A container left by a previous run (a killed devctl, a reboot) would hold
# the name and the port.
docker rm -f track-internship-db >/dev/null 2>&1 || true

docker run --rm --name track-internship-db \
  -e POSTGRES_USER=track \
  -e POSTGRES_PASSWORD=track \
  -e POSTGRES_DB=track \
  -e PGDATA=/var/lib/postgresql/data/pgdata \
  -v track-internship-pgdata:/var/lib/postgresql/data \
  -p "127.0.0.1:${PORT}:5432" \
  postgres:17-alpine
