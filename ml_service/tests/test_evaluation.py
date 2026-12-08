from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest

from app.diagnostics import Prediction
from app.evaluation.datasets import (
    DatasetValidationError,
    load_retrieval_dataset,
    validate_ml_holdout,
)
from app.evaluation.metrics import expected_calibration_error, p95, ranking_metrics
from app.evaluation.ml import evaluate_ml
from app.evaluation.rag import manual_rag_metrics
from scripts.generate_evaluation_report import render_report


def _write_jsonl(path: Path, rows: list[dict[str, Any]]) -> None:
    path.write_text(
        "".join(json.dumps(row) + "\n" for row in rows),
        encoding="utf-8",
    )


def test_ranking_metrics_calculate_recall_precision_mrr_and_ndcg() -> None:
    scores = ranking_metrics(
        ["irrelevant", "relevant-a", "relevant-b", "other"],
        {"relevant-a": 3, "relevant-b": 1},
    )

    assert scores["recall_at_5"] == 1.0
    assert scores["recall_at_10"] == 1.0
    assert scores["precision_at_5"] == 0.4
    assert scores["precision_at_10"] == 0.2
    assert scores["mrr_at_10"] == 0.5
    assert 0 < scores["ndcg_at_10"] < 1


def test_calibration_and_percentile_metrics_use_observed_values() -> None:
    assert expected_calibration_error([0.9, 0.6], [True, False], bins=10) == pytest.approx(0.35)
    assert p95([1.0, 2.0, 3.0, 4.0]) == pytest.approx(3.85)


def test_report_marks_missing_measurements_without_exposing_local_paths(tmp_path: Path) -> None:
    report = render_report(tmp_path)

    assert "**Not measured:**" in report
    assert "retrieval.json" in report
    assert str(tmp_path) not in report


def test_retrieval_dataset_rejects_unreviewed_or_out_of_range_questions(tmp_path: Path) -> None:
    passages_path = tmp_path / "passages.jsonl"
    queries_path = tmp_path / "queries.jsonl"
    _write_jsonl(
        passages_path,
        [{"passage_id": "p1", "document_id": "d1", "revision": "1", "text": "Manual text"}],
    )
    _write_jsonl(
        queries_path,
        [
            {
                "query_id": "q1",
                "question": "What is the inspection interval?",
                "relevant_passages": [{"passage_id": "p1", "relevance": 3}],
            }
        ],
    )

    with pytest.raises(DatasetValidationError, match="150-250"):
        load_retrieval_dataset(passages_path, queries_path)


def test_ml_holdout_rejects_machine_and_temporal_leakage() -> None:
    trained_until = datetime.now(UTC)
    manifest = {
        "model_version": "model-v1",
        "training_data_sha256": "a" * 64,
        "training_machine_ids": ["machine-1"],
        "trained_until": trained_until.isoformat(),
    }
    record = {
        "machine_id": "machine-1",
        "captured_at": (trained_until + timedelta(days=1)).isoformat(),
        "label": "healthy",
        "signal": [0.0],
        "metadata": {},
    }

    with pytest.raises(DatasetValidationError, match="appears in the model training manifest"):
        validate_ml_holdout([record], manifest, "model-v1", ["healthy"])

    record["machine_id"] = "machine-2"
    record["captured_at"] = (trained_until - timedelta(seconds=1)).isoformat()
    with pytest.raises(DatasetValidationError, match="must be later"):
        validate_ml_holdout([record], manifest, "model-v1", ["healthy"])


def test_ml_metrics_include_false_healthy_and_probability_calibration() -> None:
    class FixtureModel:
        def model_info(self) -> dict[str, Any]:
            return {"version": "model-v1", "classes": ["healthy", "fault"]}

        def predict(
            self,
            signal: list[float],
            _sampling_frequency_hz: int,
            _metadata: dict[str, Any],
        ) -> Prediction:
            predicted = "healthy"
            probabilities = {"healthy": 0.8, "fault": 0.2}
            return Prediction(
                diagnostic_id=str(len(signal)),
                predicted_fault=predicted,
                probabilities=probabilities,
                confidence=max(probabilities.values()),
                model_version="model-v1",
                feature_columns=[],
                processing_time_ms=1.0,
                validation_status="valid",
            )

    result = evaluate_ml(
        [
            {
                "machine_id": "m2",
                "label": "fault",
                "signal": [1.0],
                "sampling_frequency_hz": 2048,
                "metadata": {
                    "rpm": 1800,
                    "load_pct": 60,
                    "power_kw": 15,
                    "age_years": 4,
                    "temperature_c": 45,
                    "machine_type": "pump",
                    "bearing_model": "6308",
                    "sensor_mount": "bearing_housing",
                },
            },
            {
                "machine_id": "m3",
                "label": "healthy",
                "signal": [0.0],
                "sampling_frequency_hz": 2048,
                "metadata": {
                    "rpm": 1800,
                    "load_pct": 60,
                    "power_kw": 15,
                    "age_years": 4,
                    "temperature_c": 45,
                    "machine_type": "pump",
                    "bearing_model": "6308",
                    "sensor_mount": "bearing_housing",
                },
            },
        ],
        FixtureModel(),  # type: ignore[arg-type]
    )

    assert result["sample_count"] == 2
    assert result["accuracy"] == 0.5
    assert result["false_healthy_rate"] == 1.0
    assert result["confusion_matrix"]["values"] == [[1, 0], [1, 0]]
    assert result["multiclass_brier_score"] >= 0


def test_manual_rag_metrics_use_human_reviews_and_exact_citations() -> None:
    rows = [
        {
            "expected_citation_ids": ["manual:rev-2:p4"],
            "actual_citation_ids": ["manual:rev-2:p4", "case:unrelated"],
            "review": {"factual_correctness": True, "citation_correctness": False},
        },
        {
            "expected_citation_ids": ["manual:rev-3:p2"],
            "actual_citation_ids": ["manual:rev-3:p2"],
            "review": {"factual_correctness": False, "citation_correctness": True},
        },
    ]

    metrics = manual_rag_metrics(rows)

    assert metrics["human_factual_correctness_rate"] == 0.5
    assert metrics["human_citation_correctness_rate"] == 0.5
    assert metrics["citation_precision"] == pytest.approx(2 / 3)
    assert metrics["citation_recall"] == 1.0
