# Architecture (Phase 1)

```
Browser ──> apps/web (React) ──/api──> apps/api (Express) ──> PostgreSQL (Prisma)
                                            │ ├────────────> Redis
                                            │ ├────────────> Qdrant
                                            └─────────────> services/intelligence (FastAPI) ──> Qdrant, Redis
```

`packages/contracts` defines the wire contracts (Zod schemas) shared by the web app and the API. The Python service mirrors the same envelopes with Pydantic models in `app/schemas.py`; the two must be kept in sync.

## Response conventions

Every JSON response uses one of two envelopes.

```jsonc
// success
{ "success": true, "data": { ... }, "meta": { "requestId": "...", "timestamp": "ISO-8601" } }
// error
{ "success": false, "error": { "code": "NOT_FOUND", "message": "...", "details": null }, "meta": { ... } }
```

- Error codes are a closed set (`ErrorCodeSchema`) mapped to HTTP statuses in `apps/api/src/lib/errors.ts`.
- Every request has an `x-request-id`: a valid incoming id is reused, otherwise one is generated. It appears in logs and in `meta.requestId`.
- Readiness returns the success envelope with HTTP 503 when not ready, because the report itself was produced successfully.

## API structure (`apps/api/src`)

| Directory | Responsibility |
| --- | --- |
| `config` | Zod-validated environment; fails fast with a readable message |
| `lib` | Logger (pino, secret redaction), `AppError`, response helpers, HTTP client with timeout and bounded retries |
| `middleware` | Request id, timeout, not-found, centralized error handler |
| `infra` | Prisma, Redis, intelligence client, dependency probes |
| `modules/<feature>` | `routes` (wiring) -> `controller` (HTTP only) -> `service` (business logic) |

`createApp` receives all collaborators by injection, so tests need no live services.

## Cross-cutting behaviour in place

Strict TypeScript, centralized error handling, structured logging (JSON outside development, request id on every line), request timeouts, controlled retries (idempotent GET only, bounded), probe timeouts, helmet, CORS allow-list, 1 MB JSON body limit, graceful shutdown.

## Deferred to later phases

Authentication, role-based authorization, organization-level data isolation, file upload validation, Redis caching and invalidation, service-to-service authentication between API and intelligence service, rate limiting, LLM provider integrations. None of these have a surface in Phase 1.
