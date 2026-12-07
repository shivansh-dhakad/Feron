# Setup guide

## Prerequisites

- Node.js 20.11 or newer (developed on 22), npm 10+
- Python 3.11 or newer
- Docker with Compose v2 (for PostgreSQL, Qdrant, Redis)

## 1. Environment

```bash
cp .env.example .env
```

Replace every `CHANGE_ME`. The password appears in three places: `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, and inside `DATABASE_URL` / `REDIS_URL`. Keep them consistent. `.env` is git-ignored and is read by Docker Compose, the API, the intelligence service and Vite.

`NODE_ENV` is deliberately absent from `.env`: Vite would otherwise treat `vite build` as a development build. Set `NODE_ENV=production` in the process environment of deployments.

## 2. Infrastructure

```bash
npm run infra:up      # starts PostgreSQL 16, Redis 7, Qdrant and waits for health checks
npm run infra:down    # stops them (volumes are kept)
```

Ports are bound to `127.0.0.1` only.

## 3. Install and migrate

```bash
npm install                   # installs all workspaces and generates the Prisma client
npm run db:deploy             # applies migrations (use npm run db:migrate when authoring a new one)
```

If `prisma generate` was skipped during install, run `npm run db:generate`.

## 4. Intelligence service

```bash
cd services/intelligence
python -m venv .venv
.venv/bin/pip install -e ".[dev]"      # Windows: .venv\Scripts\pip
```

The heavy ML stack (PyTorch, LightGBM, Sentence Transformers, Qdrant client, BM25, LangGraph) is an optional extra, `pip install -e ".[ml]"`, and is installed in the phases that need it.

## 5. Run

Three terminals from the repo root: `npm run dev:intelligence`, `npm run dev:api`, `npm run dev:web`.

| Service | URL |
| --- | --- |
| Web | http://localhost:5173 (System status page at `/status`) |
| API | http://localhost:4000/api/v1/health/ready |
| Intelligence | http://localhost:8000/health/ready (OpenAPI at `/docs`) |

`npm run verify:infra` prints the state of every dependency through both readiness endpoints and exits non-zero if anything is down.

## Health endpoints

| Endpoint | Meaning |
| --- | --- |
| `GET /api/v1/health/live` (API), `GET /health/live` (intelligence) | Process is running. Checks no dependencies. |
| `GET /api/v1/health/ready` (API) | 200 only if PostgreSQL, Redis, Qdrant and the intelligence service are up; otherwise 503. |
| `GET /health/ready` (intelligence) | 200 only if Qdrant and Redis are up; otherwise 503. |

Both readiness responses use the standard success envelope and list each dependency with status, latency and error text.

## Troubleshooting

- **API exits at startup with "Invalid environment configuration"**: the message lists each missing or invalid variable.
- **Readiness shows `postgres` down**: confirm `DATABASE_URL` matches the Compose credentials and `npm run infra:up` finished healthy.
- **Prisma cannot download engines**: the application client uses `engineType = "client"` and needs no query-engine binary. `prisma migrate` still downloads a schema-engine binary from `binaries.prisma.sh`; allow that host on restricted networks.
