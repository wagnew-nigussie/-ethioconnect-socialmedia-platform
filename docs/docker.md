# Docker (local dev)

PostgreSQL 16 and Redis 7 for local development.

## Start

    docker compose up -d

## Check

    docker compose ps
    docker compose exec postgres pg_isready
    docker compose exec redis redis-cli ping

Expected: both containers healthy, postgres reports "accepting connections", redis replies "PONG".

## Connection strings (from host machine)

    postgresql://ethioconnect:local-dev-ethioconnect-2026@localhost:5432/ethioconnect
    redis://localhost:6379

## Environment files

Two gitignored files hold the values; two committed examples document them:

| File | Committed? | Purpose |
|------|-----------|---------|
| `.env` (root) | no | Docker Compose reads this for POSTGRES_* and REDIS_PORT |
| `.env.example` (root) | yes | Template for root `.env` |
| `backend/.env` | no | Backend process reads this for DATABASE_URL, REDIS_URL, PORT, NODE_ENV |
| `backend/.env.example` | yes | Template for backend `.env` |

The root `.env` and `backend/.env` must agree on the database credentials and port.

## Stop

    docker compose down

Stops containers; data volumes persist.

## Reset (wipe all data)

    docker compose down -v

Deletes the named volumes `postgres_data` and `redis_data`.

## Logs

    docker compose logs -f postgres
    docker compose logs -f redis

## Notes

- Host PostgreSQL service is disabled; port 5432 belongs to the Docker container.
- Backend runs on the host and reaches Postgres via `localhost:5432`.
- When the backend is later containerized, `DATABASE_URL` will use `postgres:5432` (service name).
