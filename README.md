# MaintIQ

Industrial intelligence and predictive maintenance platform for electric motors and rolling-element bearings.

**Status: Phase 1 (foundation).** The repository contains infrastructure, service skeletons, a design system and health checks. It contains no business features yet.

## Repository layout

| Path | Purpose |
| --- | --- |
| `apps/web` | React + TypeScript + Vite frontend, design system |
| `apps/api` | Express + TypeScript application API, Prisma |
| `services/intelligence` | FastAPI service (ML, hybrid RAG, investigations in later phases) |
| `packages/contracts` | Shared Zod schemas and TypeScript types for API conventions |
| `database` | Reserved for seed data and SQL utilities (migrations live in `apps/api/prisma`) |
| `infrastructure` | Docker Compose for PostgreSQL, Qdrant, Redis; stack verification script |
| `experiments` | Notebooks and model experiments (not deployed) |
| `storage` | Local file storage root (git-ignored contents) |
| `docs` | Setup guide, architecture notes, ADRs, design system |

## Quick start

See [docs/setup.md](docs/setup.md) for the full guide. In short:

```bash
cp .env.example .env            # then replace every CHANGE_ME value (also inside DATABASE_URL and REDIS_URL)
npm install
npm run infra:up                # PostgreSQL, Qdrant, Redis via Docker Compose
npm run db:deploy               # apply Prisma migrations
cd services/intelligence && python -m venv .venv && .venv/bin/pip install -e ".[dev]" && cd ../..
npm run dev:intelligence        # terminal 1
npm run dev:api                 # terminal 2
npm run dev:web                 # terminal 3 -> http://localhost:5173
npm run verify:infra            # checks the whole stack through the health endpoints
```

## Common commands

| Command | What it does |
| --- | --- |
| `npm run build` | Builds contracts, API and web |
| `npm run typecheck` | Strict type checks for all TypeScript workspaces |
| `npm test` | Unit and integration tests (contracts, API, web) |
| `npm run check:contrast -w @maintiq/web` | WCAG contrast check on design tokens |
| `cd services/intelligence && .venv/bin/pytest` | Python tests |
| `cd services/intelligence && .venv/bin/ruff check app tests` | Python lint |

## Documentation

- [Setup guide](docs/setup.md)
- [Architecture and API conventions](docs/architecture.md)
- [Design system](docs/design-system.md)
- [Architecture decision records](docs/adr)
