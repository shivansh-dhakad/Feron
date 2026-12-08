# Hybrid retrieval and cache design

The FastAPI intelligence service exposes private document ingestion, status, retrieval, and search endpoints. It accepts PDF, DOCX, CSV, and HTML uploads; validates content type and size; calculates checksums; and records document metadata, revisions, and ingestion status. Source sensor files are not retained by prediction, and a durable binary manual-storage service is not included.

## Ingestion and retrieval

Text extraction preserves available page, heading, section, and table context. Chunks are filtered for a narrow set of prompt-injection-like instructions, then indexed with document ID, organization ID, title, revision, page, section, text, and metadata. Retrieved text remains untrusted reference material.

Search obtains dense candidates from Qdrant using the configured Sentence Transformer encoder, and lexical candidates from BM25 over the in-process organization-filtered chunk corpus. Reciprocal-rank fusion combines candidates; a configured cross-encoder can rerank them. Duplicate text is removed before returning up to ten results with verifiable document/revision/page/section/chunk citations.

Historical maintenance cases are gathered separately by the investigation workflow and ranked using lexical overlap. This is not a learned case-similarity model.

### Serving limitation

Qdrant stores vector points, but the current service does not reconstruct the full BM25 corpus and document working-state maps after restart. Those structures are process-local. Durable reindexing, background ingestion, and multi-worker consistency must be implemented and validated before production use.

## Cache categories and freshness

| Category | Cached value | Freshness/invalidation |
| --- | --- | --- |
| Embedding | Model-versioned document/query vectors | 24 hours; embedding model and input content are part of the key |
| Dense retrieval | Organization/authorization-scoped vector candidates | 60 seconds; filters, model, document revisions, and generation are keyed |
| Hybrid retrieval | Fused/reranked document result set | 60 seconds; document revisions, filters, models, and retrieval generation are keyed |
| Intent classification | Low-risk structured query intent | 2 minutes; prompt/model version included |
| Machine metadata | Selected organization-scoped machine records | API category TTL and organization invalidation |
| Dashboard statistics | Organization-scoped summary data | API category TTL and organization invalidation |

Cache fills use Redis locks for request coalescing. Invalidation advances organization/category generations so old entries cannot be reused. Generated investigations, diagnoses, and other time-sensitive conclusions are not cached.

Cache analytics are recorded from actual Redis operations. Hits, misses, errors, explicit evictions, latency, and measured avoided embedding calls are partitioned by organization and category; failed/non-cacheable operations do not inflate ordinary hit/miss rates. Analytics endpoints return unavailable when no Redis activity has been measured.

## Evaluation

`scripts/evaluate_retrieval.py` compares dense, BM25 sparse, reciprocal-rank-fusion hybrid, and reranked retrieval against manually reviewed relevance labels. `scripts/benchmark_cache.py` compares cache-enabled and bypassed retrieval with a temporary Qdrant collection and reports observed Redis counters/latency. See [evaluation instructions](evaluation.md) for data requirements and privacy notes. No benchmark scores are claimed until a reviewed corpus and persisted run outputs exist.
