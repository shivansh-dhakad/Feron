# ADR 0002: Response envelope and health semantics

**Status:** accepted

**Decision.** All JSON responses use a `success` discriminated envelope with `meta.requestId` and `meta.timestamp` (see `docs/architecture.md`). Liveness never touches dependencies. Readiness checks every dependency in parallel, each with its own timeout, and returns 200 when all are up and 503 otherwise, with the full per-dependency report in the body.

**Rationale.** Orchestrators need the status code; operators and the UI need to know which dependency failed. A hanging dependency must not hang the probe. The API checks the intelligence service's liveness only, so a fault in Qdrant does not cascade into a second, misleading failure.

**Consequences.** Clients must parse the body of 503 readiness responses (the web client does via `acceptStatuses`). Contract changes are made in `packages/contracts` and mirrored in `services/intelligence/app/schemas.py`.
