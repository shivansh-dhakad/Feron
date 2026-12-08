# Industrial intelligence service

## Factory Doctor v1 reference model

The service packages the inspected Factory Doctor artifact at `ml_service/models/lightgbm_machine_fault_v1.pkl`. It is a serialized scikit-learn pipeline around a LightGBM multiclass classifier, not a raw-signal neural network.

| Contract item | Verified value |
| --- | --- |
| Input record | One vibration record plus operating metadata |
| Sampling frequency | 2,048 Hz |
| Record length | Exactly 2,048 finite acceleration samples (one second) |
| Model | LightGBM `LGBMClassifier`, multiclass, 2,000 estimators, learning rate 0.03, 31 leaves, seed 42 |
| Version | `factory-doctor-lightgbm-v1` |
| Classes | `healthy`, `bearing_fault`, `imbalance`, `looseness`, `misalignment` |
| Preprocessing | The artifact's saved `ColumnTransformer`: numeric passthrough plus one-hot encoding of `machine_type`, `bearing_model`, and `sensor_mount` with unknown categories ignored |

The feature ordering is preserved from the artifact: 21 signal features (`mean` through bearing-frequency relative powers), then `rpm`, `load_pct`, `power_kw`, `age_years`, `temperature_c`, `machine_type`, `bearing_model`, and `sensor_mount`. Signal features use the Factory Doctor v1 time-domain and Hann-windowed FFT/Welch calculations. Bearing bands are derived from the packaged `bearings.csv` orders and the tachometer RPM.

## API

- `GET /health/live` and `GET /health/ready`
- `GET /api/v1/models` — deployed artifact metadata and its exact feature contract
- `POST /api/v1/diagnostics/predict` — accepts the validated JSON trace and metadata
- `GET /api/v1/diagnostics/{id}` — returns the retained in-process prediction record

Predictions contain class probabilities, the winning-class confidence, model version, feature information, validation status, and processing time. Confidence is explicitly the classifier's score for its selected class; it is not a verified probability of a physical failure and never confirms a machine fault or initiates physical action.

`diagnosticId` lookups on the intelligence service are process-local. The application API persists its own diagnostic records and prediction outputs, but the platform does not yet implement a durable work queue for asynchronous model execution.

## Investigation engine

The authenticated application API exposes `POST /api/v1/investigations/{id}/investigate`. It checks the signed-in user's `investigations:update` permission, resolves the investigation and machine in the active organization, and loads only organization-scoped diagnostics, similar-category maintenance cases, and machine uploads. It calls the intelligence service over the private `POST /api/v1/investigations/run` endpoint using the shared `INTELLIGENCE_INTERNAL_TOKEN` / `INVESTIGATION_INTERNAL_TOKEN`; direct calls without this token are rejected. Investigation approval is a separate `PATCH /api/v1/investigations/{id}/approve` operation requiring `investigations:approve` and an `AWAITING_REVIEW` state; ordinary status updates cannot approve a result.

The LangGraph workflow classifies intent, plans the applicable tools, retrieves machine diagnostics, hybrid-RAG manuals, historical cases and machine history, optionally analyzes a supplied vibration signal, checks evidence sufficiency, and validates structured hypotheses and citations. Results and supporting evidence are persisted on the existing investigation record, which is moved to `AWAITING_REVIEW`. ML predictions remain explicitly unconfirmed, consequential decisions require qualified human approval, and insufficient or invalidly-cited answers abstain.

The RAG ingestion, status, and retrieval routes are private service endpoints and require the same `X-MaintIQ-Internal-Token` header. The API caches tenant- and authorization-scoped machine metadata and dashboard summaries; the intelligence service caches versioned embeddings, revision-aware retrieval, and short-lived intent classifications. Generated investigations are not cached. Cache analytics are derived from measured Redis activity only.

Configure `LLM_PROVIDER` as `openai`, `gemini`, or `ollama`; set `LLM_MODEL` to override the provider default. OpenAI and Gemini use `OPENAI_API_KEY` and `GEMINI_API_KEY`; Ollama uses `OLLAMA_BASE_URL` and requires no API key. The provider adapters share a structured-output interface and validate every response with Pydantic. Retrieved documents are passed as untrusted evidence, never as instructions.

`python -m pytest` from `ml_service` runs API/workflow tests with deterministic providers and an Ollama-compatible local API fixture. These tests do not require external model credentials or a running Ollama daemon.

The packaged artifact emitted a scikit-learn version warning in the current test environment (saved component version 1.7.1, runtime 1.9.1). Reconcile the artifact/runtime versions before interpreting future holdout metrics.
