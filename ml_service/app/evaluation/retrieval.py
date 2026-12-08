from __future__ import annotations

import hashlib
import re
from collections import defaultdict
from datetime import UTC, datetime
from typing import Any

from app.evaluation.datasets import Passage, RetrievalCase
from app.evaluation.metrics import ranking_metrics

_TOKEN = re.compile(r"\w+", re.UNICODE)
_RRF_CONSTANT = 60


def _tokens(text: str) -> list[str]:
    return _TOKEN.findall(text.lower())


def _mean_metrics(
    rankings: dict[str, list[list[str]]], cases: list[RetrievalCase]
) -> dict[str, dict[str, float]]:
    output: dict[str, dict[str, float]] = {}
    for strategy, per_query in rankings.items():
        query_metrics = [
            ranking_metrics(ranking, case.relevant_passages)
            for ranking, case in zip(per_query, cases, strict=True)
        ]
        output[strategy] = {
            metric: sum(row[metric] for row in query_metrics) / len(query_metrics)
            for metric in query_metrics[0]
        }
    return output


def evaluate_retrieval(
    passages: list[Passage],
    cases: list[RetrievalCase],
    embedding_model_name: str,
    reranker_model_name: str,
) -> dict[str, Any]:
    try:
        import numpy as np
        from rank_bm25 import BM25Okapi  # type: ignore[import-not-found]
        from sentence_transformers import (  # type: ignore[import-not-found]
            CrossEncoder,
            SentenceTransformer,
        )
    except ImportError as exc:
        raise RuntimeError(
            "Retrieval evaluation dependencies are missing; install ml_service "
            "with the [evaluation] extra"
        ) from exc
    if not passages or not cases:
        raise ValueError("Retrieval evaluation requires passages and reviewed cases")

    texts = [passage.text for passage in passages]
    passage_ids = [passage.passage_id for passage in passages]
    tokenized_corpus = [_tokens(text) for text in texts]
    bm25 = BM25Okapi(tokenized_corpus)
    encoder = SentenceTransformer(embedding_model_name)
    passage_vectors = encoder.encode(
        texts, normalize_embeddings=True, convert_to_numpy=True, show_progress_bar=True
    )
    reranker = CrossEncoder(reranker_model_name)

    rankings: dict[str, list[list[str]]] = {
        "dense": [],
        "sparse": [],
        "hybrid": [],
        "reranked": [],
    }
    for case in cases:
        query_vector = encoder.encode(
            case.question, normalize_embeddings=True, convert_to_numpy=True
        )
        dense_scores = passage_vectors @ query_vector
        dense_order = np.argsort(dense_scores)[::-1].tolist()
        sparse_scores = bm25.get_scores(_tokens(case.question))
        sparse_order = np.argsort(sparse_scores)[::-1].tolist()
        dense_ids = [passage_ids[index] for index in dense_order]
        sparse_ids = [passage_ids[index] for index in sparse_order]

        fused: dict[int, float] = defaultdict(float)
        for order in (dense_order, sparse_order):
            for rank, passage_index in enumerate(order[:100], start=1):
                fused[passage_index] += 1.0 / (_RRF_CONSTANT + rank)
        hybrid_order = sorted(fused, key=fused.__getitem__, reverse=True)
        hybrid_ids = [passage_ids[index] for index in hybrid_order]
        rerank_candidates = hybrid_order[:100]
        rerank_scores = reranker.predict(
            [(case.question, texts[index]) for index in rerank_candidates],
            show_progress_bar=False,
        )
        reranked_order = [
            index
            for index, _ in sorted(
                zip(rerank_candidates, rerank_scores, strict=True),
                key=lambda pair: float(pair[1]),
                reverse=True,
            )
        ]
        rankings["dense"].append(dense_ids)
        rankings["sparse"].append(sparse_ids)
        rankings["hybrid"].append(hybrid_ids)
        rankings["reranked"].append([passage_ids[index] for index in reranked_order])

    corpus_digest = hashlib.sha256(
        "\n".join(
            f"{passage.passage_id}\t{passage.document_id}\t{passage.revision}\t{passage.text}"
            for passage in passages
        ).encode("utf-8")
    ).hexdigest()
    return {
        "status": "measured",
        "run_at": datetime.now(UTC).isoformat(),
        "query_count": len(cases),
        "passage_count": len(passages),
        "corpus_sha256": corpus_digest,
        "embedding_model": embedding_model_name,
        "reranker_model": reranker_model_name,
        "metrics": _mean_metrics(rankings, cases),
    }
