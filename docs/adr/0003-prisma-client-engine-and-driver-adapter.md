# ADR 0003: Prisma with `engineType = "client"` and the pg driver adapter

**Status:** accepted

**Context.** The default Prisma client loads a native query-engine binary downloaded from `binaries.prisma.sh`. That download fails on restricted networks (it failed in the build sandbox for this phase) and adds a platform-specific binary to every deployment image.

**Decision.** Use `engineType = "client"` with `@prisma/adapter-pg`. Queries are compiled by a WASM query compiler and executed through `pg`. The client is constructed in `backend/src/infra/prisma.ts`.

**Consequences.** No native query engine at runtime. `prisma migrate` still uses the schema-engine binary, so migration commands need network access to `binaries.prisma.sh` once (or a pre-provisioned engine). Connection pooling is configured on the `pg` adapter. The schema and migrations live in `database/prisma`. Revisit if a future Prisma release changes the client engine's status.
