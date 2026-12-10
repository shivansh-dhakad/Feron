# FERON code audit — 10 December 2026

## Scope and method

I read the whole application: the React frontend, the Express API, the Prisma schema, the
FastAPI intelligence service, the scripts, the tests and the docs. I did not change code.

I ran these checks:

| Check | Command | Result |
| --- | --- | --- |
| TypeScript | `npm run typecheck` (contracts, API, web) | Pass, exit 0 |
| API tests | `npm run test -w @feron/api` | 8 files, 39 tests pass |
| ML tests | `ml_service/.venv/Scripts/python.exe -m pytest -q` | 32 tests pass |
| Model load | pytest model tests | `InconsistentVersionWarning`: artifact saved with scikit-learn 1.7.1, runtime is 1.9.1 |

I did not run the full stack. No PostgreSQL, Redis, Qdrant, LLM provider, or browser session was
used. Findings come from code reading, except the warnings above. I mark each item as
"read-only" when I did not see the behavior at runtime.

Severity: **Critical** = cross-tenant data exposure or broken trust boundary. **High** = broken
security control, data loss, or a core feature that cannot work. **Medium** = likely bug, weak
control, or scaling limit. **Low** = quality, documentation, or minor risk.

---

## Critical

### C1. Uploaded document metadata can overwrite the RAG tenant and text payload (read-only)

`ml_service/app/rag.py`, `RagService._index` builds the Qdrant payload like this:

```python
payload={"document_id": ..., "organization_id": chunk.organization_id, ...,
         "text": chunk.text, **chunk.metadata}
```

`chunk.metadata` is the user-supplied `x-document-metadata` JSON. The API accepts any JSON object
(`core.routes.ts`, `POST /documents/ingest`). A user with `documents:write` can send:

```json
{"organization_id": "<victim organization uuid>", "text": "attacker text", "document_id": "..."}
```

The spread runs last, so these keys replace the trusted values. The chunk then passes the victim
organization's Qdrant filter and appears in their search results and investigation evidence.

Also, the overwritten `document_id` breaks citations, and overwritten `text` replaces the real
content. This defeats the tenant isolation claim in the README and `docs/architecture.md`.

Fix: set trusted fields after the merge:

```python
payload={**chunk.metadata, "organization_id": chunk.organization_id,
         "document_id": chunk.document_id, "text": chunk.text, ...}
```

Better: allow-list the metadata keys the backend accepts.

### C2. Intelligence prediction and model routes have no authentication (read-only)

`ml_service/app/diagnostic_routes.py` and `model_routes.py` register routers without the
`require_internal_token` dependency. `GET /api/v1/diagnostics/{id}` looks up predictions in a
process-wide dictionary with no organization check. `POST /api/v1/diagnostics/predict` runs model
inference for anyone who can reach the service.

The RAG and investigation routers do check `x-feron-internal-token`, and the README says internal
routes require a shared token. That claim is not true for prediction and model routes.

Impact: unauthenticated compute use, model metadata disclosure, and prediction lookup by UUID
across all organizations. The port is bound to `127.0.0.1` in the launcher, but a deployment that
exposes port 8000 exposes these routes.

Fix: add the token dependency to every `/api/v1` router. Scope the lookup by organization, or
remove `GET /diagnostics/{id}` if it is not needed.

### C3. Deleting a document does not delete its vectors or text (read-only)

`DELETE /documents/:id` (`core.routes.ts`) deletes only the Prisma row. The Qdrant points created
by `POST /documents/ingest` remain. Stored content also remains in `RagService.chunks` until the
process restarts, and retrieval caches remain valid until their TTL.

Impact: a "deleted" manual or SOP still appears in knowledge search and in investigation evidence
and citations. This breaks data-retention and privacy expectations and the delete control in the
UI. Citations also point at a document row that no longer exists.

Fix: delete the matching Qdrant points (`document_id` filter), drop the in-memory chunks, and
invalidate `dense_retrieval` and `hybrid_retrieval` generations. Do the same for document updates
that change content or revision.

### C4. Placeholder secrets pass validation

`backend/src/config/env.ts` and `ml_service/app/config.py` only check the length of
`INTELLIGENCE_INTERNAL_TOKEN` / `INVESTIGATION_INTERNAL_TOKEN`. The `.env.example` placeholder
`CHANGE_ME_TO_A_RANDOM_64_CHARACTER_SECRET` is 41 characters, so a copied `.env` starts with a
known service token. `AUTH_TOKEN_PEPPER` has no minimum length or entropy check at all.

Impact: a deployment that forgets one edit exposes the internal service token. Session and reset
token hashes also lose their pepper.

Fix: reject values that contain `CHANGE_ME`, require the pepper in production, and fail startup on
known placeholders.

---

## High

### H1. Ingestion time budgets disagree, so uploads can return 504 while work continues

- Express `requestTimeout` is 30 s for every route except the investigation run.
- `IntelligenceClient.ingestDocument` uses `investigationTimeoutMs` (120 s by default).
- The browser uses `timeoutMs: 120_000` for `apiUpload`.

A 20 MB PDF that takes more than 30 s returns `UPSTREAM_TIMEOUT` from the API. The handler keeps
running. Retrying creates another document version and a second set of vectors. `predict` and
`documents/search` have the same 30 s budget on both sides, so the timeout race is close.

Fix: give ingest, search, and predict explicit request-timeout allowances, and make the timeout
cancel the handler.

### H2. Email is never sent in production (read-only)

`server.ts` always constructs `LoggerMailer`. It logs the verification and reset links. It does not
send mail. A production user therefore cannot verify an account or reset a password. Links appear
only in logs, and only when `exposeLinksInLog` is true (development).

Fix: add a real mailer for non-development environments, or document that the prototype is
local-only and hide the resend flows.

### H3. `trust proxy` is always 1, so clients can spoof their IP (read-only)

`app.set("trust proxy", 1)` is unconditional. If the API is not behind exactly one trusted proxy,
`req.ip` comes from `X-Forwarded-For`. Rate-limit keys and audit IP addresses are then attacker
controlled. The per-IP login, register, forgot-password and demo limits can be bypassed with a new
header value on each request.

Fix: set `trust proxy` from configuration. Do not trust the header when there is no proxy.

### H4. `GET /auth/me` can return an invalid CSRF token and log the user out of the UI (read-only)

`AuthController.me` sets `csrfToken` to the request header token, or the cookie token only if it
matches the session hash. For a GET request there is no header, so the value can be `""`.
`AuthStateDataSchema` requires `csrfToken: z.string().min(1)`.

If the CSRF cookie is missing, expired, or stale, `/auth/me` returns 200 with an empty token. The
frontend fails schema validation, treats the call as an error, and `ProtectedRoute` sends the user
to the login page. The session itself is still valid. Mutations then fail until a new login sets
the cookie again.

Fix: always return a fresh CSRF token for the active session (or reissue the cookie), and never
send an empty token in a success envelope.

### H5. Prisma errors become 500 errors, not 409 or 400

`errorHandler` maps only `AppError`, `ZodError`, and body-parser `type` errors. Unique and foreign
key violations fall through to `INTERNAL_ERROR`.

Concrete cases:

- Duplicate `Machine.externalId` (`@@unique([organizationId, externalId])`).
- Two uploads with the same title: both read `_max(version)` and write the same
  `(organizationId, title, version)` key.
- Duplicate `SensorUpload.storageKey` (unique).
- Deleted or invalid foreign keys.

Impact: 500 responses, noisy logs, and confusing UI errors. Fix: map `Prisma.PrismaClientKnownRequestError`
codes `P2002` to 409 and `P2003` to 400/404. Wrap the document-version read and insert in one
transaction or use a retry.

### H6. Cross-organization diagnostic references are accepted

- `POST /maintenance-cases` accepts `diagnosticId` and never checks that the diagnostic belongs to
  the active organization or to the given machine (`core.routes.ts`).
- `POST /investigations` checks the diagnostic organization but not that it belongs to the selected
  machine.

Impact: broken tenant isolation by reference, and analytics that pair a case with another tenant's
prediction. Foreign keys expose the existence of other tenants' IDs. The UI shows a misleading link.

Fix: validate both the organization and the machine on create and update. Make the check part of
the transaction.

### H7. Any known account can be locked out (read-only)

Five wrong passwords lock an account for 15 minutes (`AuthService.login`). The rate-limit key
includes the client IP, so a distributed attacker is not stopped. An attacker who knows an email
address can keep the account locked with repeated attempts.

Fix: use progressive delays per account and per IP, add a CAPTCHA or proof-of-work for repeated
failures, and notify the account owner.

### H8. Readiness is public and does real work on every call (read-only)

`/api/v1/health/ready` runs PostgreSQL, Qdrant, and intelligence probes per request with no auth or
rate limit. It is linked from the public `/status` page. The response includes probe error strings,
which can contain database hosts or driver detail.

Impact: an easy load amplifier against the database and the ML service, plus information disclosure
to the public.

Fix: cache the readiness result for a few seconds, rate-limit it, and return only coarse error
text in production.

### H9. A cache miss can block a request for up to 120 seconds

`RedisCacheService.getOrCompute` waits for a foreign lock in a 50 ms polling loop for up to
120 seconds. The Express request timeout is 30 seconds, but the handler keeps waiting after the
504. Under a hot-key load or a slow compute, connections pile up.

Fix: bound the wait to the request deadline, use a shorter lock wait, and abort on request close.

### H10. In-memory state grows without a limit

- `ModelService._predictions` keeps every prediction for the life of the process.
- `RagService.documents` and `RagService.chunks` keep every document and chunk.
- `investigation_routes._engines` is never evicted.

Impact: steady memory growth, and loss of all RAG state on restart (already documented as a
limitation). Fix: cap or TTL these maps, or move them to Redis/dtabase.

---

## Medium

### M1. RAG ingest crashes on re-upload after a failed ingest (read-only)

`RagService.ingest` checks duplicates with:

```python
self.chunks.get(status.document_id, [None])[0].organization_id
```

If a previous document with the same checksum failed, `chunks[document_id]` does not exist, so the
default `[None]` is used and `None.organization_id` raises `AttributeError`. The exception happens
outside the `try`, so the route returns a 500.

Fix: store the organization with the status, or guard the lookup.

### M2. The relevance threshold setting is unused

`rag_min_relevance_score` exists in `config.py` and `.env.example` (0.15), but `RagService.search`
never applies it. `insufficientEvidence` is true only when the result list is empty. Low-score
chunks are returned as evidence, and the UI labels them with an RRF score.

Fix: filter results below the threshold before the result limit, and set `insufficientEvidence`
from the same filter.

### M3. Retrieval quality depends on process memory

BM25 runs only over chunks in the current process. After a restart, only dense hits carry their
text in the Qdrant payload, so the lexical side is weak. Document revisions used in the cache key
also come from this memory. The README lists this as a limitation, but it changes ranking and
dedupe behavior, not just durability.

### M4. Investigation prompts have no token budget

Up to 10 manuals at 12,000 characters each, 10 cases, 20 history rows, and machine JSON are sent to
the LLM. There is no truncation by total size, and the provider timeout is 45 s by default. Large
organizations will hit provider limits or time out.

### M5. Investigation state changes have no state machine

- `PATCH /investigations/:id/approve` accepts an abstained result; there is no check that the
  result has findings.
- `PATCH /investigations/:id/status` lets a holder of `investigations:update` move an approved
  investigation back to `DRAFT` or to `CLOSED`. Approval is a separate permission, but un-approving
  is not.
- Status changes are not audited.

Fix: define allowed transitions, audit each change, and require `investigations:approve` to leave
`APPROVED`.

### M6. Audit trail has blind spots

- Failed logins, rate limits and registrations are written with `organizationId: null`. The org
  audit view filters by organization, so these events are invisible in the UI.
- Machine, document, report and saved-view changes are not audited.
- The audit list is capped at 100 entries with no pagination or date filter.
- Audit rows have no retention policy.

### M7. Admins cannot run a diagnostic in the UI (read-only)

`DiagnosticsPage` sets `canRun = hasPermission("diagnostics:run") && !isAdmin`, and shows admins a
read-only health report. The `ADMIN` role includes `diagnostics:run` on the server. This is either a
deliberate product rule that is not documented, or a bug. Either way the UI and RBAC disagree.

### M8. UI claims that saved reports join the knowledge base

`InvestigationsPage` says saved reports "join the organization knowledge base for future
investigations". `POST /reports` only writes a `Report` row with a JSON payload. Nothing ingests
reports into RAG. The claim is false.

### M9. Permissions and statuses exist with no implementation

- `reports:approve` and `reports:export` are granted but no route uses them. `ReportStatus` never
  moves past `DRAFT`, and `generatedAt` is never set.
- `settings:write` is granted but no route changes organization settings.
- `POST /diagnostics` creates a `QUEUED` diagnostic. No worker ever runs it. The row stays queued
  forever.
- `POST /sensor-uploads` stores metadata only, with a user-chosen `storageKey` and `byteSize` up to
  1 GB. No file is stored and no diagnostic consumes it.
- There is no endpoint to remove an organization member, change an email, or change a password
  while signed in.
- A VIEWER cannot delete their own saved view, because `PATCH`/`DELETE /saved-views` require
  `reports:create`.

### M10. Frontend has no error boundary

`main.tsx` and `App.tsx` do not wrap the tree in an error boundary. A render error in a page
unmounts the whole app and shows a blank page.

### M11. Logout clears the UI even when the server call fails

`AuthProvider.logout` calls `applyAuth(null)` in `finally`. If the request fails (network, CSRF
mismatch, 403), the server session stays alive but the UI shows a signed-out state. A later reload
restores the session. Users may assume they are signed out when they are not.

### M12. User enumeration

- `POST /auth/register` returns 409 for an existing email.
- `POST /org/members` returns 404 "No registered user found" for an unknown email.
- A locked account returns 429 with a specific message, while a wrong password returns 401.

Login already equalizes Argon2 timing. The remaining differences still reveal account state.

### M13. Reset and verification tokens are in URL query strings

`/verify-email?token=...` and `/reset-password?token=...` put secrets in the URL. They reach browser
history, referrer headers, proxy logs and screenshots. The token lifetime is 24 h and 30 min, and
reset revokes all sessions, which limits the damage. Prefer a POST from a short-lived code, or a
fragment-based link.

### M14. CSRF endpoint trusts an existing cookie value

`AuthController.csrf` reuses any existing `feron_csrf` cookie of 16+ characters. A sibling subdomain
that can set cookies on the parent domain can fix the double-submit token. Session binding happens
on protected routes, which limits this. Still, issue a server-generated token and rotate it.

### M15. Token pepper is optional in production

`AUTH_TOKEN_PEPPER` is optional in the schema and `.env.example` only suggests it. Without it,
session and token hashes are plain SHA-256. Tokens are high entropy, so this is not directly
exploitable, but the defense-in-depth control can silently disappear.

### M16. Redis rate limiter has two failure modes

`incr` and `pexpire` are separate calls. If `pexpire` fails, the key never expires and the client is
blocked permanently. In production there is no in-memory fallback, so a Redis error fails login and
register with a 500. In development the fallback sticks after the first error until restart.

### M17. Unbounded file parsing

A 20 MB PDF, DOCX or CSV is parsed in-process. There is no page limit, cell limit or parse timeout.
A small compressed file can expand into a lot of text or CPU. `pandas.read_csv` reads the whole CSV.
Run parsing in a worker with limits, or use a queue.

### M18. Uploaded bytes are trusted by the declared content type

The backend forwards `x-file-content-type` to the ML service. The ML service checks it against an
allow-list and parses accordingly. Nothing verifies the magic bytes. A mislabelled file produces a
confusing 400/500, and a crafted file reaches a parser that does not expect it.

### M19. Reliability analytics is heavy and partly mixed

`GET /analytics/reliability` loads up to 20,000 diagnostics and 20,000 cases, then runs nested
per-machine and per-case loops, for the current and the previous period, on every request. The
`faultClass` filter applies to diagnostics only, so case KPIs mix fault classes. There is no cache
or pre-aggregation. Expect slow responses on large tenants.

### M20. Cache analytics cost is high on cold reads

`/analytics/cache` with `range=30d` reads 2,880 Redis hashes per category (up to six categories) on
a cache miss, from the API process. The 15-second `dashboard_stats` cache limits the impact, but a
tenant with many distinct filters can generate repeated cold scans.

### M21. Sensor upload identifiers are user controlled

`POST /sensor-uploads` accepts an arbitrary `storageKey` (unique) and `byteSize` up to 1 GB. A user
can reserve a key that another upload later needs, causing a 500 from the unique constraint. No file
is written, so the record asserts something that is not true.

### M22. `LoggerMailer` logs reset links in development

Development logs contain working reset and verification tokens. That is convenient, but it means a
shared dev log can take over accounts. Keep the exposure explicit and time-bound.

### M23. Sessions and tokens are never pruned

`Session` and `VerificationToken` rows accumulate. There is no cleanup job for expired or revoked
sessions and consumed tokens. Long-running databases grow without bound.

### M24. Request timeout does not abort the handler

`requestTimeout` calls `next(AppError)` but does not cancel the running work. The handler can still
persist rows after the client received a 504. Combined with client retries, this creates duplicate
documents, diagnostics, or investigations.

### M25. Investigation evidence is detached from document chunks

`InvestigationEvidence.documentChunkId` is never set when the engine persists evidence. The
`include: { documentChunk: ... }` on GET always returns null, and the foreign key is unused.
Citations live only in a JSON string with no referential integrity.

### M26. Archived machines are still counted

`GET /machines` returns archived machines unless `archived=false` is passed. Several pages request
all machines and filter in the client; the analytics routes do not filter `archivedAt` at all.
Archived assets therefore appear in fleet counts, risk scores and health reports. There is also no
way to unarchive a machine.

### M27. Query sorting is inconsistent

`GET /investigations` ignores the requested `sort` and always orders by `updatedAt`. `GET /machines`
maps `title` to `name` but accepts `createdAt` and `updatedAt`. Invalid page values produce a raw
Zod 400 through `Page.parse`, which is fine, but the API surface is inconsistent.

### M28. Empty or stale front end build output is present

`frontend/dist` exists in the workspace. A deployment that serves it without a fresh `npm run build`
can serve old code. There is no version control metadata in this folder (`.git` is absent), so
build provenance cannot be checked.

---

## Low

- **L1. No version control or license.** There is no `.git` folder and no license file. The README
  already notes the missing license.
- **L2. OpenAPI drift.** `docs/openapi.yaml` omits `/auth/*`, `/org/*`, `/saved-views`,
  `/documents/ingest`, `/documents/search`, `/diagnostics/predict`, `/diagnostics/{id}`,
  `/investigations/{id}/investigate`, `/investigations/{id}/approve`, `/maintenance-cases/{id}` and
  `/analytics/reliability`. It documents `/diagnostics` GET/POST, but the UI never uses that POST.
- **L3. README overstates internal authentication.** It says internal intelligence routes require a
  shared token. Prediction and model routes do not (see C2).
- **L4. Model artifact mismatch.** Pytest prints `InconsistentVersionWarning`: the pickled
  preprocessor was saved with scikit-learn 1.7.1 and loaded with 1.9.1. Predictions run, but the
  README correctly asks for a resolved and re-evaluated artifact.
- **L5. Deprecated FastAPI startup hooks.** `@app.on_event("startup"/"shutdown")` is deprecated in
  recent FastAPI versions. Use lifespan handlers.
- **L6. Test coverage is narrow.** 39 API tests and 32 ML tests pass. The core-cache, reliability
  analytics, frontend analytics pages, saved views, org member flows, and the security findings
  above are not covered. There is no CI workflow and no lint configuration in the repository.
- **L7. `ml_service` docs are public.** `docs_url="/docs"` is enabled in all environments. Hide it
  in production, or keep the service on a private network.
- **L8. Pytest cache write warning.** `.pytest_cache` is not writable in this workspace. Only a
  local environment issue, not a product bug.
- **L9. Demo seed requires development.** Good, but `start-feron-demo.bat` prints a single password
  for four roles and relies on a migrated database. It does not check that the database is not
  shared.
- **L10. Hard-coded UI metadata.** `DiagnosticsPage` uses demo metadata (RPM 1480, bearing 6205) and
  a fixed 2048 Hz sample rate. The bearing list comes from the model artifact; a machine whose model
  is not in `bearings.csv` will get a 400.

---

## Suggested fix order

1. C1 payload merge, C2 route authentication, C3 vector deletion. These are tenant and data
   boundaries.
2. C4 placeholder rejection and H3 proxy configuration. These protect every other control.
3. H2 real mailer or a clear local-only mode, and H4 `/auth/me` CSRF recovery.
4. H5 error mapping and H1/H9 timeout work. They remove 500s and stuck requests.
5. H6 reference validation and H7 lockout policy.
6. M-items by user impact: H10/M24 memory and cancels, M9 unimplemented permissions, M5 state
   machine, M6 audit coverage.
7. Documentation: OpenAPI, the RAG claim in the UI, and C2 in the README.

## What remains unverified

- The RAG payload override (C1) and the ingest crash (M1) were not exercised against a live
  Qdrant/ML service.
- Timeout and lock-wait behavior was read from code, not measured.
- The frontend was not opened in a browser, so visual, accessibility and mobile findings are
  outside this report.
- No load test was run, so the performance items are estimates from code structure.
