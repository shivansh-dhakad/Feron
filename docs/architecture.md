# MaintIQ system architecture

This note describes the implemented portfolio prototype, not a verified production deployment.

![MaintIQ service architecture](architecture.svg)

## Service boundaries

| Service | Stack | Responsibility |
| --- | --- | --- |
| `frontend` | React, TypeScript, Vite | Public site, authenticated workspace, form validation, and organization-scoped user workflows |
| `backend` | Express, TypeScript, Zod, Prisma | Session and CSRF handling, RBAC, organization authorization, persistence, audit events, proxy/orchestration calls, and analytics APIs |
| `ml_service` | FastAPI, Pydantic, scikit-learn, LightGBM, Sentence Transformers, BM25, LangGraph | Vibration inference, document ingestion/retrieval, structured investigation workflow, and internal health checks |
| PostgreSQL | Prisma schema | Durable user, organization, machine, diagnostic, document metadata, investigation, case, report, and audit records |
| Redis/Valkey | Redis clients | Session/rate-limit cache, application caches, retrieval caches, and observed cache metrics |
| Qdrant | Vector database | Dense document passage vectors with organization and citation payloads |

TypeScript API contracts live in `shared`; Python request/response contracts are validated with Pydantic in `ml_service`. The services run as separate processes and require external infrastructure. The repository does not include a Docker Compose deployment or production infrastructure manifest.

## Request and data flow

1. The browser sends same-origin `/api/v1` requests through the configured frontend proxy. Authenticated mutations carry an HTTP-only session cookie and CSRF header.
2. Express derives the active organization from the authenticated session, checks permission requirements, validates request data, and persists application records with Prisma.
3. Internal intelligence requests use a shared service token. The FastAPI service validates requests and returns typed predictions or investigation results; access-controlled results are stored through the application API.
4. Retrieval reads organization-filtered Qdrant candidates and BM25 candidates, combines them, and returns source metadata for review.
5. Cache analytics read Redis measurement counters and time-series buckets. Empty or failed measurements are not replaced with sample values.

## Authentication and authorization

- Password hashes use Argon2id. Sessions are represented by opaque tokens; only hashes are persisted.
- Session cookies are `HttpOnly`; CSRF tokens are required for state-changing requests.
- API permissions are checked server-side. The active organization is resolved from the session rather than accepted from a user-controlled request field.
- Organization identifiers are applied to database lookups, Qdrant filters, and cache keys. Cross-organization resources are not disclosed as existing.
- Local-development Redis fallbacks are process-local and are not suitable for production. Production configuration requires Redis/Valkey and the internal intelligence token.

## Data and cache boundaries

PostgreSQL holds application records; Qdrant stores document vectors and passage payloads; Redis holds expiring cache entries and measured metrics. Cache identity includes organization and authorization scope plus the relevant model, query, filter, document revision, or generation inputs. Ingestion invalidates affected retrieval generations.

The current intelligence service keeps document/chunk working state and the BM25 corpus in process memory. Qdrant vectors persist independently, but the service does not yet rebuild all BM25 working state after a process restart. Durable ingestion/reindexing and multi-worker consistency are release limitations.

For category TTLs, stampede protection, invalidation, and measured metrics, see [the RAG and cache design](rag-engine.md).

## ML, retrieval, and investigation

The prediction artifact is a serialized scikit-learn preprocessing pipeline around a LightGBM classifier. The model contract is a one-second vibration trace at 2,048 Hz and required machine metadata. A model score is not a calibrated failure probability or a confirmed root cause.

Investigations gather persisted diagnostic, machine, case, and retrieved manual evidence. Retrieved text is untrusted data. Structured answers and citations are validated; unsupported or insufficient evidence can result in abstention. Human review remains mandatory for consequential maintenance decisions, and the system has no actuator command integration.

Provider selection and credentials are deployment-managed environment configuration. There is no secure organization-level provider-settings API. See [the ML service guide](ml-service.md) and [the evaluation methodology](evaluation.md).

## API conventions

JSON APIs use a standard success/error envelope and request IDs. Zod schemas validate TypeScript boundaries; Pydantic schemas validate intelligence requests and outputs. Health endpoints distinguish process liveness from dependency readiness. The executable TypeScript schemas in `backend/src/modules/core/core.routes.ts` and the [OpenAPI document](openapi.yaml) define the current application API.

## Local development and deployment boundary

See [setup](setup.md) for external service requirements, environment variables, migrations, and local processes. The launcher script starts application processes only; it does not provision infrastructure. A public deployment still needs managed PostgreSQL, Redis/Valkey, Qdrant, private service networking, TLS, secure secret storage, production cookie/CORS configuration, data-retention decisions, and deployment-specific security/accessibility validation.
