from __future__ import annotations

from collections.abc import Sequence
from datetime import UTC, datetime
from typing import Any

import numpy as np
from numpy.typing import NDArray
from sklearn.metrics import (  # type: ignore[import-untyped]
    accuracy_score,
    confusion_matrix,
    precision_recall_fscore_support,
)

from app.diagnostics import ModelService
from app.evaluation.metrics import expected_calibration_error
from app.schemas import MachineMetadata


def evaluate_ml(records: Sequence[dict[str, Any]], service: ModelService) -> dict[str, Any]:
    if not records:
        raise ValueError("ML evaluation requires labeled holdout records")
    model_info = service.model_info()
    classes = [str(label) for label in model_info["classes"]]
    actual: list[str] = []
    predicted: list[str] = []
    probabilities: list[list[float]] = []
    for row in records:
        metadata = MachineMetadata.model_validate(row["metadata"])
        result = service.predict(
            row["signal"],
            int(row["sampling_frequency_hz"]),
            metadata.model_dump(),
        )
        actual.append(str(row["label"]))
        predicted.append(result.predicted_fault)
        probabilities.append([result.probabilities[label] for label in classes])

    precision, recall, f1, support = precision_recall_fscore_support(
        actual, predicted, labels=classes, zero_division=0
    )
    matrix = confusion_matrix(actual, predicted, labels=classes)
    unhealthy = [index for index, label in enumerate(actual) if label != "healthy"]
    false_healthy_rate = (
        sum(predicted[index] == "healthy" for index in unhealthy) / len(unhealthy)
        if unhealthy
        else None
    )
    probability_matrix: NDArray[np.float64] = np.asarray(
        probabilities, dtype=np.float64
    )
    one_hot: NDArray[np.float64] = np.asarray(
        [[float(label == expected) for label in classes] for expected in actual],
        dtype=np.float64,
    )
    confidences = probability_matrix.max(axis=1).tolist()
    correctness = [guess == expected for guess, expected in zip(predicted, actual, strict=True)]
    return {
        "status": "measured",
        "run_at": datetime.now(UTC).isoformat(),
        "model_version": model_info["version"],
        "sample_count": len(records),
        "machine_count": len({str(row["machine_id"]) for row in records}),
        "classes": classes,
        "accuracy": float(accuracy_score(actual, predicted)),
        "macro_f1": float(np.mean(f1)),
        "per_class": {
            label: {
                "precision": float(precision[index]),
                "recall": float(recall[index]),
                "f1": float(f1[index]),
                "support": int(support[index]),
            }
            for index, label in enumerate(classes)
        },
        "confusion_matrix": {
            "labels": classes,
            "values": matrix.astype(int).tolist(),
        },
        "false_healthy_rate": false_healthy_rate,
        "multiclass_brier_score": float(np.mean(np.sum((probability_matrix - one_hot) ** 2, axis=1))),
        "expected_calibration_error_10_bins": expected_calibration_error(
            confidences, correctness
        ),
    }
