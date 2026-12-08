from __future__ import annotations

import math
from collections.abc import Sequence


def ranking_metrics(
    ranked_passage_ids: Sequence[str],
    relevance: dict[str, int],
    *,
    k5: int = 5,
    k10: int = 10,
) -> dict[str, float]:
    unique_ranked = list(dict.fromkeys(ranked_passage_ids))
    relevant_ids = set(relevance)
    top5 = unique_ranked[:k5]
    top10 = unique_ranked[:k10]
    hits5 = sum(passage_id in relevant_ids for passage_id in top5)
    hits10 = sum(passage_id in relevant_ids for passage_id in top10)
    reciprocal_rank = next(
        (1.0 / rank for rank, passage_id in enumerate(top10, start=1) if passage_id in relevant_ids),
        0.0,
    )
    dcg = sum(
        (2**relevance.get(passage_id, 0) - 1) / math.log2(rank + 1)
        for rank, passage_id in enumerate(top10, start=1)
    )
    ideal_grades = sorted(relevance.values(), reverse=True)[:k10]
    ideal_dcg = sum(
        (2**grade - 1) / math.log2(rank + 1)
        for rank, grade in enumerate(ideal_grades, start=1)
    )
    return {
        "recall_at_5": hits5 / len(relevant_ids),
        "recall_at_10": hits10 / len(relevant_ids),
        "precision_at_5": hits5 / k5,
        "precision_at_10": hits10 / k10,
        "mrr_at_10": reciprocal_rank,
        "ndcg_at_10": dcg / ideal_dcg if ideal_dcg else 0.0,
    }


def expected_calibration_error(
    confidences: Sequence[float], correct: Sequence[bool], bins: int = 10
) -> float:
    if len(confidences) != len(correct):
        raise ValueError("confidence and correctness arrays must have equal lengths")
    if not confidences:
        raise ValueError("calibration requires at least one prediction")
    if bins < 1:
        raise ValueError("bins must be positive")
    error = 0.0
    total = len(confidences)
    for bin_index in range(bins):
        lower = bin_index / bins
        upper = (bin_index + 1) / bins
        indexes = [
            index
            for index, confidence in enumerate(confidences)
            if lower <= confidence < upper or (bin_index == bins - 1 and confidence == 1.0)
        ]
        if indexes:
            mean_confidence = sum(confidences[index] for index in indexes) / len(indexes)
            accuracy = sum(correct[index] for index in indexes) / len(indexes)
            error += len(indexes) / total * abs(mean_confidence - accuracy)
    return error


def p95(values: Sequence[float]) -> float:
    if not values:
        raise ValueError("p95 requires at least one measurement")
    ordered = sorted(values)
    position = (len(ordered) - 1) * 0.95
    lower = math.floor(position)
    upper = math.ceil(position)
    if lower == upper:
        return ordered[lower]
    fraction = position - lower
    return ordered[lower] + (ordered[upper] - ordered[lower]) * fraction
