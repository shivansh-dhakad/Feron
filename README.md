# FERON

**See Beyond the Machine.**

FERON is a portfolio-stage industrial maintenance application for organizing rotating-equipment records, running vibration-based fault predictions, retrieving technical references, and supporting engineer-reviewed investigations.

> **Project status:** software prototype. No production deployment, industrial customer, or independently validated model/retrieval performance is claimed. See [the evaluation report](docs/phase10-evaluation-report.md) for what has and has not been measured.

## Project overview

Maintenance teams often need to correlate vibration signals, operating context, manuals, and prior repair notes during an equipment issue. FERON brings these records into one organization-scoped workflow and keeps model outputs advisory: a prediction is not a confirmed fault, and an engineer remains responsible for consequential decisions.

## Problem statement

Rotating-equipment troubleshooting is slowed by fragmented records and manual handoffs. General-purpose language models are not a substitute for signal analysis, source traceability, or plant-specific review. FERON is designed to combine deterministic vibration features, document retrieval, historical case context, and structured review without autonomous machine control.

## Key features

- React/TypeScript workspace with responsive navigation, light/dark themes, accessible loading/error/empty states, and authenticated routes.
- Organization-scoped machine, diagnostic, investigation, document, maintenance-case, report, and audit records through the API.
- Vibration input validation and Factory Doctor LightGBM inference for the model's documented classes.
- Dense + BM25 document retrieval, reciprocal-rank fusion, optional reranking, revision-aware citations, and a structured LangGraph investigation workflow.
- Redis-backed cache categories and analytics sourced from observed Redis activity; no sample statistics are substituted.
- Session authentication, CSRF protection, role-based permissions, organization isolation, and human approval boundaries.

## Architecture diagram

![FERON service architecture](docs/architecture.svg)

The [architecture notes](docs/architecture.md) describe service boundaries and request/data flows in more detail.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Web | React 18, TypeScript, Vite, React Router, TanStack Query, Recharts, Lucide React |
| Application API | Node.js, Express, TypeScript, Zod, Prisma |
| Intelligence | Python 3.11+, FastAPI, scikit-learn, LightGBM, Sentence Transformers, BM25, LangGraph |
| Persistence and cache | PostgreSQL, Redis/Valkey, Qdrant |
| Tests and quality | Vitest, pytest, Ruff, mypy, TypeScript checks, token contrast script |

## System workflow

1. An authenticated user selects an organization machine and provides a vibration trace plus required operating metadata.
2. The API validates the request and persists the diagnostic record; the intelligence service applies the Factory Doctor feature contract and returns class scores.
3. An engineer can create an investigation that gathers accessible diagnostic, machine, case, and retrieved-document evidence.
4. Dense and lexical retrieval return source passages with document/revision/page/chunk citations. The investigation workflow validates structured output and may abstain when evidence is insufficient.
5. A qualified user reviews the investigation and decides what action, if any, is appropriate. FERON does not operate physical equipment.

## RAG pipeline

The intelligence service extracts supported PDF, DOCX, CSV, and HTML content, chunks it around document structure, filters prompt-injection-like text, and indexes passage vectors in Qdrant with organization and citation metadata. At query time it combines dense vector candidates with BM25 lexical candidates using reciprocal-rank fusion and can rerank results with a cross-encoder. Returned citations include document, revision, page/section, and chunk identifiers.

The investigation workflow treats user and retrieved content as untrusted evidence, validates structured responses and citations, reports uncertainty, and abstains when its evidence checks fail. Ingestion uses narrow known-pattern filtering, not a general prompt-injection detector or immunity guarantee. See [RAG design and cache policy](docs/rag-engine.md).

## ML integration

The packaged Factory Doctor v1 artifact is a serialized scikit-learn preprocessing pipeline around a LightGBM multiclass classifier. Its contract expects 2,048 finite vibration samples at 2,048 Hz plus operating metadata. The output includes class scores and the model version. Confidence is the model's score for its selected class; it is **not** a calibrated probability or verified diagnosis.

The model's training provenance and a reviewed, machine-disjoint temporal holdout are not present in this repository. Therefore no model-quality score is reported. Further model details are in [the ML service guide](docs/ml-service.md).

## Cache architecture

Redis caches embeddings, dense retrieval candidates, hybrid retrieval results, low-risk intent classifications, selected machine metadata, and dashboard summaries. Keys incorporate organization/authorization scope and relevant model, document revision, filter, and generation inputs. TTLs, invalidation, request coalescing, and cache error handling are category-specific. Time-sensitive investigation conclusions are not cached.

Cache analytics are derived from actual Redis operations and report unavailable when there are no measurements. The cache A/B evaluator requires a reviewed query workload and configured Redis/Qdrant services; it has not been run for this release. See [cache evaluation instructions](docs/evaluation.md#cache-ab-benchmark).

## Security and guardrails

- Opaque server-managed sessions use `HttpOnly` cookies; state-changing requests require CSRF validation.
- Authorization is checked server-side using the active session organization and role permissions; client filters are not an authorization boundary.
- Cache keys and retrieval filters are organization/authorization scoped.
- Internal intelligence routes require a shared service token; production configuration requires Redis and the internal token.
- Logs redact configured secret fields. Retrieved manuals and user content are untrusted data, never executable instructions.
- ML outputs remain predictions; investigation approval is a separate permissioned operation. The application does not send actuator commands.
- One-click demo sign-in is shown only in Vite development and the API route is registered only for `NODE_ENV=development`, loopback requests, and accounts with membership solely in the demo organization. Production builds omit the buttons and route.
- Local demo-account passwords used for standard sign-in are supplied to the backend seed command and are not embedded in the frontend.

These are application controls, not a substitute for a deployment security review or operational safety process.

## Evaluation methodology

The framework validates human-reviewed data before computing:

- Retrieval Recall@5/10, Precision@5/10, MRR@10, and nDCG@10 across dense, sparse, hybrid, and reranked retrieval.
- Manual factual/citation review and optional RAGAS faithfulness, context precision/recall, answer relevancy, and factual correctness.
- ML accuracy, macro/per-class precision and recall/F1, confusion matrix, false-healthy rate, Brier score, and calibration, with machine/time leakage checks.
- Cache enabled/disabled latency, P95, Redis hit/miss/error activity, measured avoided embedding calls, and Redis memory delta.

Dataset schemas, commands, privacy notes, and test coverage boundaries are in [docs/evaluation.md](docs/evaluation.md). RAGAS is opt-in and may send evaluation content to a configured provider; obtain data-owner approval first.

## Actual benchmark results

**No retrieval, RAG, ML holdout, or cache A/B benchmark was measured for this release.** The required reviewed question/passage corpus, reviewed RAG outputs, ML training manifest and holdout, and cache benchmark run outputs are absent. The generated [evaluation report](docs/phase10-evaluation-report.md) marks each unavailable result as not measured rather than substituting a fixture or estimate.

The packaged model also emitted a scikit-learn version warning during regression tests: the artifact contains components saved with 1.7.1 while the current environment uses 1.9.1. Resolve this compatibility mismatch before relying on future model measurements.

## Screenshots

Screenshots are captured from the local application UI. The public pages do not contain production/customer metrics. The authenticated workspace requires configured backend services and is not represented with invented data.

![FERON landing page](docs/screenshots/landing-page.png)

![FERON setup guide](docs/screenshots/get-started.png)

![FERON sign-in page](docs/screenshots/sign-in.png)

## Local setup

### Prerequisites

- Node.js 20.11+ and npm 10+
- Python 3.11+
- PostgreSQL, Redis/Valkey, and Qdrant reachable from the services
- A configured LLM provider for investigation synthesis (Ollama, OpenAI, or Gemini)

### Configure and install

1. Copy `.env.example` to `.env`; replace every `CHANGE_ME` value. Keep the file private and never commit credentials.
2. Install JavaScript workspaces and apply the database migrations:

   ```powershell
   npm install
   npm run db:deploy
   ```

3. Install the intelligence service and optional model/retrieval dependencies:

   ```powershell
   Set-Location ml_service
   python -m venv .venv
   .\.venv\Scripts\python.exe -m pip install -e ".[dev,ml]"
   Set-Location ..
   ```

4. On Windows, run `start-feron-demo.bat` to seed the local role accounts and start the application. It generates a temporary password, prints the login details, and opens the frontend. The database must already be migrated and reachable. For manual seeding, set a unique strong `DEMO_SEED_PASSWORD` in the server-only `.env` and run `npm run db:seed:demo`.

### Run

On Windows, run `start-feron.bat` after setup to open the web, API, and intelligence services in separate terminals. Use `start-feron-demo.bat` to seed local demo roles first and launch the same services. The demo launcher generates a temporary password for the run and displays it with the seeded login emails. Both launchers check that port 5173 is free and do not install dependencies or start PostgreSQL, Redis, Qdrant, or Ollama.

Or start three terminals. In the intelligence terminal, activate the ML environment before launching its service:

```powershell
Set-Location ml_service
.\.venv\Scripts\Activate.ps1
Set-Location ..
npm run dev:intelligence
```

In the other two terminals, from the repository root:

```powershell
npm run dev:api
npm run dev:web
```

Default local URLs are the frontend at `http://localhost:5173`, API readiness at `http://localhost:4000/api/v1/health/ready`, and intelligence readiness at `http://localhost:8000/health/ready`.

## Deployment

The repository does not include a verified production deployment or deployment manifests. A deployment needs separately managed web, API, and intelligence processes; PostgreSQL; TLS-enabled Redis/Valkey; Qdrant; and the chosen LLM provider. Configure production URLs, secure cookies, CORS allow-lists, strong independent internal-service tokens, database TLS, and secret storage in the hosting platform. Set `NODE_ENV=production`; the API requires Redis/Valkey and the internal intelligence token in that mode.

Build the JavaScript workspaces with `npm run build`. Run the API from its built output using the workspace start command; run the intelligence service with an ASGI server bound to the deployment interface. The frontend build is static output from `frontend/dist`. Validate health/readiness endpoints and run a deployment-specific security, privacy, accessibility, load, and data-retention review before exposing a public instance.

## Limitations and future work

- No verified customers, industrial deployments, or measured diagnostic/retrieval performance are claimed.
- Reviewed industrial retrieval/RAG datasets and model training provenance/holdout are not included.
- RAG document/chunk working state and BM25 corpus are held in the intelligence process; durable restart/reindex and multi-worker behavior need a production design and validation.
- Source sensor files are not retained by prediction, and provider credentials/model choice are deployment-managed rather than organization-admin configurable.
- Browser/device testing with authenticated production-like services, assistive technology, and real mobile/tablet hardware remains outstanding.
- Resolve the model artifact/runtime scikit-learn mismatch and complete a reproducible holdout evaluation.
- Add durable ingestion orchestration, reviewed datasets, CI automation, and documented deployment infrastructure before describing this as production-ready.
- No repository license is currently declared; choose one before inviting redistribution or external contributions.

## Portfolio materials

- [Architecture and system design](docs/architecture.md)
- [RAG engine and cache design](docs/rag-engine.md)
- [Evaluation methodology and report](docs/evaluation.md)
- [Example investigation walkthrough and demo notes](docs/portfolio-walkthrough.md)
- [Short public-site UI montage](docs/portfolio-demo.mp4) (captioned screenshots; not a live investigation recording)
- [Resume-ready project description](docs/portfolio-resume.md)

### Resume description

Built a multi-tenant predictive-maintenance portfolio application with a React/TypeScript workspace, a secure Express/Prisma API, and a FastAPI intelligence service. Integrated vibration-based LightGBM inference, revision-aware hybrid manual retrieval, evidence-validated investigations, Redis cache analytics, and leakage-aware evaluation tooling; documented that benchmark scores remain unmeasured pending reviewed industrial datasets.

## License

No license file is included. All rights remain with the applicable copyright holders unless a license is added.
