# Migrations

`migrations/` is the live history, applied to the PostgreSQL database by
`prisma migrate deploy` (`npm run db:migrate` in development).
`20261203144657_postgres_baseline` is the first PostgreSQL migration: it
replays the whole SQLite-era schema (the 27 migrations under
`../migrations-sqlite/`) as PostgreSQL, so a fresh database needs nothing else.

`../migrations-sqlite/` is the SQLite history, kept as-is and no longer
applied. It is what the one-off `scripts/sqlite-to-postgres.mjs` reads to know
where a SQLite file left off, and what documents how the schema grew before
the move. Do not add migrations there; new ones go in `migrations/`.
