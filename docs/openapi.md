# MaintIQ API v1 service contract

All endpoints are rooted at `/api/v1`, use the standard response envelope, and return an `x-request-id` response header. Protected endpoints require the HTTP-only session cookie and use the CSRF token returned by `GET /auth/csrf` for state-changing requests. The machine-readable [OpenAPI 3.1 specification](openapi.yaml) is maintained alongside this guide.

## Resource modules

| Module | Base path | Main operations |
| --- | --- | --- |
| Organizations and users | `/org`, `/auth` | organization settings, memberships, roles, user profile and sessions |
| Machines | `/machines` | create, list/filter/page/sort, get, update, archive, and history |
| Sensor uploads | `/sensor-uploads` | register and list validated upload metadata |
| Diagnostics | `/diagnostics` | create a queued diagnostic, list, and retrieve |
| Documents | `/documents` | register/version, list, retrieve metadata/chunks, update metadata and ingestion state |
| Investigations | `/investigations` | create, history, retrieve, status, evidence, and engineer feedback |
| Maintenance cases | `/maintenance-cases` | create and list machine-scoped historical cases |
| Reports | `/reports` | create and list organization reports |
| Audit logs | `/audit-logs` | list organization-scoped audit events |
| Cache analytics | `/analytics/cache`, `/analytics/cache/timeseries`, `/analytics/performance` | inspect organization-scoped Redis cache metrics and latency trends |

## Contract guarantees

- The active organization comes exclusively from the authenticated session; no endpoint accepts an organization ID for data access.
- List endpoints support bounded pagination where applicable (`page`, `pageSize`), deterministic sorting (`sort`, `order`), and module filters such as machine category, archived state, document ingestion status, and machine ID.
- UUID path parameters and request bodies are validated with Zod. Invalid requests receive a `VALIDATION_ERROR` envelope.
- Cross-organization identifiers are reported as `NOT_FOUND` so resource existence is not leaked.
- Diagnostic runs only create a queued record. The backend never starts or actuates physical equipment.
- Cache analytics requires `reports:read`; its range is `1h`, `24h`, `7d`, or `30d` (default `24h`), and cache categories can be selected individually. Metrics are read from Redis activity only. When Redis measurements are unavailable, responses indicate that state instead of reporting estimates.

For exact request fields, refer to the Zod schemas in `backend/src/modules/core/core.routes.ts`; they are the executable TypeScript service contract.
