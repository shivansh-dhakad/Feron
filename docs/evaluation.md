# MaintIQ evaluation framework (Phase 10)

The evaluation commands consume reviewed, versioned data and persist JSON result files. They do
not synthesize industrial questions, labels, or performance scores. An absent input, unavailable
service, or cache operation error is a failed/not-measured run, not a zero-valued result.

## Required human-reviewed data

There is no source manual corpus or vibration holdout dataset in this workspace. The six rows in
`ml_service/models/bearings.csv` are bearing-frequency metadata, not labeled sensor examples.
Consequently, retrieval, RAG, and ML model-quality scores are pending until the actual corpus,
human relevance labels, RAG outputs, and training provenance are supplied. Do not copy test fixtures
or generated examples into the evaluation dataset.

### Retrieval corpus and labels

Create UTF-8 JSONL files outside source control or in an approved, access-controlled evaluation
location:

`passages.jsonl` rows require `passage_id`, `document_id`, `revision`, `text`; `page_number` is
optional. Each passage must come from the cited document revision.

`queries.jsonl` must contain 150-250 unique questions. Every row requires `query_id`, `question`,
`relevant_passages` (a non-empty list of `{ "passage_id": "...", "relevance": 1 }` labels, graded
1-3), and `review` with a human `reviewer`, timezone-aware ISO-8601 `reviewed_at`, and
`status: "approved"`. Relevant passage IDs must exist in the corpus. Query and passage content
must be approved for local embedding/model evaluation.

Run the comparison from `ml_service` after installing the optional evaluation dependencies:

```powershell
.\.venv\Scripts\python.exe -m pip install -e ".[evaluation]"
.\.venv\Scripts\python.exe scripts\evaluate_retrieval.py `
  --passages evaluation\data\passages.jsonl `
  --queries evaluation\data\queries.jsonl `
  --output evaluation\results\retrieval.json
```

The report compares the configured dense encoder, BM25 sparse ranking, reciprocal-rank-fusion
hybrid ranking, and the configured cross-encoder reranker. It reports macro averages across
questions for Recall@5/10, Precision@5/10, MRR@10, and nDCG@10. Precision uses `k` as its
denominator; nDCG uses graded relevance. Corpus and model identifiers are included in results.

### RAG outputs and review

`rag_cases.jsonl` contains 150-250 unique, actually generated RAG cases. Each row requires
`case_id`, `question`, `answer`, `reference_answer`, `retrieved_contexts`, `expected_citation_ids`,
`actual_citation_ids`, and the same approved human-review record. The review must include boolean
`factual_correctness` and `citation_correctness` judgments. Citation IDs must refer to the exact
document revision and page/chunk checked by the reviewer.

```powershell
.\.venv\Scripts\python.exe scripts\evaluate_rag.py `
  --cases evaluation\data\rag_cases.jsonl `
  --output evaluation\results\rag.json
```

This always calculates human factual/citation correctness and exact citation precision/recall.
RAGAS faithfulness, context precision, context recall, answer relevancy, and factual correctness
are opt-in:

```powershell
$env:RAGAS_API_KEY = "<approved evaluator credential>"
$env:RAGAS_BASE_URL = "<approved OpenAI-compatible endpoint>"
$env:RAGAS_MODEL = "<approved evaluator model>"
$env:RAGAS_EMBEDDING_MODEL = "<approved embedding model>"
.\.venv\Scripts\python.exe scripts\evaluate_rag.py `
  --cases evaluation\data\rag_cases.jsonl `
  --run-ragas `
  --output evaluation\results\rag.json
```

`--run-ragas` sends prompts, answers, retrieved contexts, and references to that evaluator. Obtain
data-owner approval first; do not use production-confidential documents with an unapproved external
provider. The optional evaluator configuration is deliberately separate from MaintIQ runtime
credentials and is never printed by the tool.

### ML holdout and leakage controls

The holdout is JSONL with `machine_id`, timezone-aware `captured_at`, `label`, `signal`,
`sampling_frequency_hz`, and valid Factory Doctor `metadata`. A separate training manifest must
identify the exact model version, a 64-character training-data SHA-256, every training machine ID,
and `trained_until`. The evaluator rejects machine overlap and any holdout sample at or before the
training cutoff. The manifest must come from the model's training provenance; an invented or
incomplete manifest is not evidence that leakage was prevented.

```powershell
.\.venv\Scripts\python.exe scripts\evaluate_ml.py `
  --holdout evaluation\data\ml_holdout.jsonl `
  --training-manifest evaluation\data\training_manifest.json `
  --output evaluation\results\ml.json
```

The output includes accuracy, macro F1, per-class precision/recall/F1/support, confusion matrix,
false-healthy rate among non-healthy examples, multiclass Brier score, and 10-bin expected
calibration error. Model-quality results cannot be calculated from the packaged model alone.

### Cache A/B benchmark

The cache benchmark loads the reviewed corpus into a uniquely named temporary Qdrant collection
and uses a synthetic organization scope. It runs the same queries repeatedly with the production
Redis cache enabled and bypassed, measures end-to-end average and P95 retrieval latency, reads
category-specific Redis hit/miss/error and avoided-embedding-call counters, and samples Redis
`used_memory` before and after. The temporary collection is deleted in `finally`; Redis memory is
process-wide, so its delta can include concurrent activity. Redis failures invalidate the run.

```powershell
.\.venv\Scripts\python.exe scripts\benchmark_cache.py `
  --passages evaluation\data\passages.jsonl `
  --queries evaluation\data\queries.jsonl `
  --repetitions 2 `
  --output evaluation\results\cache.json
```

This benchmark requires the configured Redis and Qdrant services and the configured RAG models.
It includes measured embedding, dense-retrieval, and hybrid-retrieval cache activity. It does not
claim avoided remote LLM calls; the RAG retrieval workload does not call an LLM.

## End-to-end and frontend regression matrix

| Scenario | Automated coverage |
| --- | --- |
| Normal prediction and invalid signal contract | `ml_service/tests/test_diagnostics.py` |
| Uncertain/unsupported and missing-evidence abstention; bad citations; provider authentication | `ml_service/tests/test_investigation.py` |
| Malicious document instruction filtering and revision metadata | `ml_service/tests/test_rag_trust.py` |
| Organization/authorization cache separation, measured hit/miss, Redis failure fallback, invalidation | `ml_service/tests/test_cache.py` |
| Cross-organization authorization and IDOR protections | `backend/test/rbac.test.ts` |
| Service unavailability and readiness failures | `ml_service/tests/test_health.py`, `backend/test/health.test.ts` |
| Loading/error and authentication behavior in the UI | `frontend/src/pages/__tests__` |

Run the deterministic suites without external LLM credentials:

```powershell
Set-Location ml_service
.\.venv\Scripts\python.exe -m pytest
Set-Location ..
npm test
npm run check:contrast --workspace=@maintiq/web
```

The existing UI suite is component-level (Vitest/jsdom); it does not establish real-device mobile
or tablet layout, assistive-technology compatibility, or full keyboard-navigation conformance.
Those require a browser/device run against an authenticated test stack and should be recorded with
viewport, browser, test date, and any issues before release. Do not mark those checks passed from
component tests alone.

## Report generation

Run each available evaluator to write `ml_service/evaluation/results/{retrieval,rag,ml,cache}.json`,
then generate the report:

```powershell
.\.venv\Scripts\python.exe scripts\generate_evaluation_report.py
```

The generated [Phase 10 report](phase10-evaluation-report.md) includes only result files whose
status is `measured`; missing components are explicitly marked not measured.
