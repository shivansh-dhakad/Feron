# Setup guide

## Prerequisites

- Node.js 20.11 or newer (developed on 22), npm 10+
- Python 3.11 or newer
- A Supabase project with PostgreSQL access
- Redis and Qdrant instances reachable by the backend and ML service

## Repository layout

| Directory | Contents |
| --- | --- |
| `frontend` | React and Vite user interface |
| `backend` | Express API, application modules, and API tests |
| `ml_service` | FastAPI application and ML-service tests |
| `shared` | Zod contracts shared by frontend and backend |
| `database/prisma` | Prisma schema and migrations |
| `infrastructure` | Stack verification script |
| `docs` | Project documentation and architecture decisions |

## 1. Environment

```bash
cp .env.example .env
# Windows PowerShell: Copy-Item .env.example .env
```

Replace every `CHANGE_ME`. Set `DATABASE_URL` to the direct PostgreSQL connection string from the Supabase dashboard's **Connect** panel and retain `sslmode=require`. Set `REDIS_URL` and `QDRANT_URL` to reachable managed or self-hosted services. `.env` is git-ignored and is read by the API, ML service, and Vite.

`NODE_ENV` is deliberately absent from `.env`: Vite would otherwise treat `vite build` as a development build. Set `NODE_ENV=production` in the process environment of deployments. Generate a random shared secret for `INTELLIGENCE_INTERNAL_TOKEN` and `INVESTIGATION_INTERNAL_TOKEN`; they must match. Select `LLM_PROVIDER=ollama` for local inference or configure the appropriate OpenAI/Gemini key.

## 2. Configure Supabase and external services

1. Create a Supabase project and copy its **direct PostgreSQL** connection string into `DATABASE_URL`.
2. Set `REDIS_URL` and `QDRANT_URL` for your externally hosted services. Use `redis://` for a plain (non-TLS) endpoint and `rediss://` only when the provider requires TLS. For local API development only, `REDIS_URL` may be blank or unreachable: the API uses process memory for its session cache and rate limits, which reset when the API restarts. Session records themselves remain in PostgreSQL. Production requires a reachable Redis or Valkey service; Redis is included in production readiness checks.
3. Keep these services private or restrict their network access to the API and ML deployments.

## 3. Install and migrate

```bash
npm install                   # installs frontend, backend, and shared workspaces
npm run db:deploy             # applies database/prisma migrations to Supabase
```

If Prisma client generation was skipped during install, run `npm run db:generate`. Use `npm run db:migrate` when authoring a new migration.

For local development, `npm run db:seed:demo` creates four email-verified demo users (ADMIN, MAINTENANCE_ENGINEER, ANALYST, and VIEWER) in one demo organization. For manual seeding, set a unique, strong, server-only `DEMO_SEED_PASSWORD` in `.env`; the password is not embedded in the frontend or supplied with this repository. The command requires a reachable, migrated PostgreSQL database and refuses to run when `NODE_ENV=production`. On Windows, `start-feron-demo.bat` asks you to confirm the configured database is isolated development data, then generates a temporary password, seeds the accounts, starts the services, and prints the login emails and password. Each run resets all four demo accounts to that run's password. In Vite development, the login page also offers one-click sign-in for the admin, engineer, and analyst demo roles. The matching API route exists only in development and accepts loopback requests for accounts belonging only to the demo organization; production builds omit the buttons and route. The viewer remains available through standard password sign-in only. Never seed shared or production databases with these local accounts.

## 4. Intelligence service

```bash
cd ml_service
python -m venv .venv
.venv/bin/pip install -e ".[dev]"      # Windows: .venv\Scripts\pip
```

LangGraph is part of the service dependencies. The heavy model/retrieval stack (PyTorch, LightGBM, Sentence Transformers, Qdrant client, BM25) remains an optional extra, `pip install -e ".[ml]"`. Ollama must be running locally with the configured model pulled (for example, `ollama pull qwen3:8b`); set `LLM_MODEL` to the pulled model name. OpenAI and Gemini require their API credentials.

## 5. Run

On Windows, run `start-feron.bat` from the repository root to start the frontend, API, and intelligence service in separate command windows and open the frontend. Use `start-feron-demo.bat` to seed demo accounts and then start the same services. Both launchers expect the `.env` file, installed npm dependencies, and `ml_service\.venv` to already exist; they do not install dependencies, migrate the database, or start/provision PostgreSQL, Redis, Qdrant, or Ollama.

Alternatively, open three terminals. In the intelligence terminal, activate the ML virtual environment from the repository root before starting the service:

```powershell
Set-Location ml_service
.\.venv\Scripts\Activate.ps1
Set-Location ..
npm run dev:intelligence
```

In the other two terminals, from the repository root, run `npm run dev:api` and `npm run dev:web`.

| Service | URL |
| --- | --- |
| Frontend | http://localhost:5173 (System status page at `/status`) |
| Backend API | http://localhost:4000/api/v1/health/ready |
| ML service | http://localhost:8000/health/ready (OpenAPI at `/docs`) |

`npm run verify:infra` prints the state of every dependency through both readiness endpoints and exits non-zero if anything is down.

## Health endpoints

| Endpoint | Meaning |
| --- | --- |
| `GET /api/v1/health/live` (API), `GET /health/live` (intelligence) | Process is running. Checks no dependencies. |
| `GET /api/v1/health/ready` (API) | 200 only if PostgreSQL, Qdrant and the intelligence service are up; production also requires Redis. Otherwise 503. |
| `GET /health/ready` (intelligence) | 200 only if Qdrant and Redis are up; otherwise 503. |

Both readiness responses use the standard success envelope and list each dependency with status, latency and error text.

## Troubleshooting

- **API exits at startup with "Invalid environment configuration"**: the message lists each missing or invalid variable.
- **Readiness shows `postgres` down**: confirm `DATABASE_URL` is the Supabase direct PostgreSQL connection string, its password is correct, and it includes `sslmode=require`.
- **Prisma cannot download engines**: the application client uses `engineType = "client"` and needs no query-engine binary. `prisma migrate` still downloads a schema-engine binary from `binaries.prisma.sh`; allow that host on restricted networks.
