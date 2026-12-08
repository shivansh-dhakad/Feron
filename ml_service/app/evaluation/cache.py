from __future__ import annotations

import html
from collections.abc import Callable
from datetime import UTC, datetime
from importlib.util import find_spec
from statistics import mean
from time import perf_counter
from typing import Any, TypeVar, cast
from uuid import uuid4

import redis

from app.cache import RedisCache
from app.config import Settings
from app.evaluation.datasets import Passage, RetrievalCase
from app.evaluation.metrics import p95
from app.rag import RagService

T = TypeVar("T")


class _UncachedBackend:
    def get_or_compute(
        self,
        _category: str,
        _organization_id: str,
        _authorization_scope: str,
        _key_parts: object,
        _ttl_seconds: int,
        compute: Callable[[], T],
        *,
        avoided_provider_call: bool = False,
    ) -> T:
        del avoided_provider_call
        return compute()

    def invalidate(self, _category: str, _organization_id: str) -> int:
        return 0

    def generation(self, _category: str, _organization_id: str) -> str:
        return "0"

    def close(self) -> None:
        return None


def _category_delta(
    before: dict[str, float], after: dict[str, float]
) -> dict[str, float]:
    return {
        key: after.get(key, 0.0) - before.get(key, 0.0)
        for key in set(before) | set(after)
    }


def benchmark_retrieval_cache(
    passages: list[Passage],
    cases: list[RetrievalCase],
    settings: Settings,
    *,
    repetitions: int = 2,
) -> dict[str, Any]:
    if not cases or not passages:
        raise ValueError("Cache evaluation requires a corpus and reviewed questions")
    if repetitions < 2:
        raise ValueError("Cache evaluation requires at least two repetitions")
    if find_spec("qdrant_client") is None:
        raise RuntimeError(
            "Retrieval evaluation dependencies are missing; install ml_service "
            "with the [evaluation] extra"
        )
    collection_name = f"maintiq_eval_{uuid4().hex}"
    organization_id = str(uuid4())
    evaluation_settings = settings.model_copy(
        update={"rag_collection_name": collection_name}
    )
    cache = RedisCache(evaluation_settings)
    redis_client = redis.Redis.from_url(
        evaluation_settings.redis_url,
        decode_responses=True,
        socket_connect_timeout=1,
        socket_timeout=2,
    )
    enabled = RagService(evaluation_settings, cache=cache)
    disabled = RagService(evaluation_settings, cache=_UncachedBackend())
    categories = ("embedding", "dense_retrieval", "hybrid_retrieval")
    try:
        source = "".join(
            f"<h2>{html.escape(passage.passage_id)}</h2>"
            f"<p>{html.escape(passage.text)}</p>"
            for passage in passages
        )
        status = enabled.ingest(
            f"<html><body>{source}</body></html>".encode(),
            "phase10-evaluation.html",
            "text/html",
            organization_id,
            "Phase 10 evaluation corpus",
            "evaluation",
            {},
        )
        if status.status != "READY":
            raise RuntimeError(f"Evaluation corpus ingestion failed: {status.error}")
        disabled.chunks = enabled.chunks
        disabled.documents = enabled.documents
        disabled._encoder, disabled._reranker, disabled._qdrant = enabled._models()
        for category in categories:
            cache.invalidate(category, organization_id)

        def run_queries(service: RagService) -> tuple[list[float], int]:
            latencies: list[float] = []
            result_count = 0
            for _ in range(repetitions):
                for case in cases:
                    started = perf_counter()
                    results, _ = service.search(
                        case.question,
                        organization_id,
                        {},
                        authorization_scope="phase10-evaluation",
                    )
                    latencies.append((perf_counter() - started) * 1000)
                    result_count += len(results)
            return latencies, result_count

        disabled_latencies, disabled_result_count = run_queries(disabled)
        metrics_before = {
            category: cache.metrics_snapshot(organization_id, category)
            for category in categories
        }
        memory_before = int(
            cast(dict[str, Any], redis_client.info("memory"))["used_memory"]
        )
        enabled_latencies, enabled_result_count = run_queries(enabled)
        memory_after = int(
            cast(dict[str, Any], redis_client.info("memory"))["used_memory"]
        )
        metrics_after = {
            category: cache.metrics_snapshot(organization_id, category)
            for category in categories
        }
        category_metrics = {
            category: _category_delta(metrics_before[category], metrics_after[category])
            for category in categories
        }
        errors = sum(values.get("errors", 0.0) for values in category_metrics.values())
        if errors:
            raise RuntimeError(
                f"Cache benchmark observed {int(errors)} Redis operation errors; "
                "results are not valid"
            )
        total_hits = sum(values.get("hits", 0.0) for values in category_metrics.values())
        total_misses = sum(values.get("misses", 0.0) for values in category_metrics.values())
        total_requests = total_hits + total_misses
        enabled_count = len(enabled_latencies)
        disabled_count = len(disabled_latencies)
        if not enabled_count or not disabled_count:
            raise RuntimeError("Cache benchmark did not complete any retrieval requests")
        return {
            "status": "measured",
            "run_at": datetime.now(UTC).isoformat(),
            "query_count": len(cases),
            "passage_count": len(passages),
            "repetitions": repetitions,
            "cache_enabled": {
                "request_count": enabled_count,
                "hit_count": int(total_hits),
                "miss_count": int(total_misses),
                "error_count": int(errors),
                "hit_rate_percent": 100 * total_hits / total_requests if total_requests else None,
                "average_latency_ms": mean(enabled_latencies),
                "p95_latency_ms": p95(enabled_latencies),
                "retrieved_result_count": enabled_result_count,
                "embedding_model_calls_avoided": int(
                    category_metrics["embedding"].get("avoided_provider_calls", 0.0)
                ),
                "categories": category_metrics,
                "redis_used_memory_bytes_before": memory_before,
                "redis_used_memory_bytes_after": memory_after,
                "redis_used_memory_delta_bytes": memory_after - memory_before,
            },
            "cache_disabled": {
                "request_count": disabled_count,
                "average_latency_ms": mean(disabled_latencies),
                "p95_latency_ms": p95(disabled_latencies),
                "retrieved_result_count": disabled_result_count,
            },
            "measurement_note": (
                "The benchmark uses a temporary Qdrant collection and synthetic organization "
                "scope, and removes that collection on exit. Redis memory is process-wide; "
                "the delta may include concurrent Redis activity. Avoided calls refer to "
                "embedding-model invocations measured by the existing Redis cache metric."
            ),
        }
    finally:
        try:
            for category in categories:
                cache.invalidate(category, organization_id)
            if enabled._qdrant is not None:
                enabled._qdrant.delete_collection(collection_name)
        finally:
            disabled.cache.close()
            redis_client.close()
            cache.close()
