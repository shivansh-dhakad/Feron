from __future__ import annotations

import time
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import joblib
import pandas as pd
import structlog

from app.features import SAMPLE_COUNT, SAMPLE_RATE_HZ, extract_features

MODEL_VERSION = "factory-doctor-lightgbm-v1"
MODEL_PATH = Path(__file__).resolve().parents[1] / "models" / "lightgbm_machine_fault_v1.pkl"
BEARING_PATH = Path(__file__).resolve().parents[1] / "models" / "bearings.csv"


@dataclass(frozen=True)
class Prediction:
    diagnostic_id: str
    predicted_fault: str
    probabilities: dict[str, float]
    confidence: float
    model_version: str
    feature_columns: list[str]
    processing_time_ms: float
    validation_status: str


class ModelService:
    def __init__(self) -> None:
        self._artifact: dict[str, Any] | None = None
        self._bearings: dict[str, dict[str, float]] = {}
        self._predictions: dict[str, Prediction] = {}

    def load(self) -> None:
        artifact = joblib.load(MODEL_PATH)
        required = {"model", "preprocessor", "label_encoder", "feature_columns"}
        if not isinstance(artifact, dict) or not required <= artifact.keys():
            raise RuntimeError("Invalid Factory Doctor model artifact")
        bearings = pd.read_csv(BEARING_PATH, dtype={"bearing_model": str})
        self._artifact = artifact
        self._bearings = {str(row.bearing_model): {key: float(getattr(row, key)) for key in ("bpfo_order", "bpfi_order", "bsf_order", "ftf_order")} for row in bearings.itertuples(index=False)}

    @property
    def loaded(self) -> bool:
        return self._artifact is not None

    def model_info(self) -> dict[str, Any]:
        if not self._artifact:
            raise RuntimeError("Model is not loaded")
        return {"version": MODEL_VERSION, "architecture": "LightGBM multiclass classifier", "samplingFrequencyHz": SAMPLE_RATE_HZ, "requiredSampleCount": SAMPLE_COUNT, "classes": list(self._artifact["label_encoder"].classes_), "featureColumns": self._artifact["feature_columns"], "supportedMachineCategories": ["electric_motor", "rolling_element_bearing"]}

    def predict(self, signal: list[float], sampling_frequency_hz: int, metadata: dict[str, Any]) -> Prediction:
        if not self._artifact:
            raise RuntimeError("Model is not loaded")
        if sampling_frequency_hz != SAMPLE_RATE_HZ:
            raise ValueError(f"Sampling frequency must be {SAMPLE_RATE_HZ} Hz")
        if len(signal) != SAMPLE_COUNT:
            raise ValueError(f"Signal must contain exactly {SAMPLE_COUNT} samples")
        bearing = self._bearings.get(str(metadata["bearing_model"]))
        if not bearing:
            raise ValueError("Unsupported bearing_model for the Factory Doctor v1 model")
        started = time.perf_counter()
        frame = extract_features(signal, metadata, bearing)
        columns: list[str] = self._artifact["feature_columns"]
        transformed = self._artifact["preprocessor"].transform(frame.loc[:, columns])
        probabilities = self._artifact["model"].predict_proba(transformed)[0]
        labels: list[str] = list(self._artifact["label_encoder"].classes_)
        mapping = {label: float(value) for label, value in zip(labels, probabilities, strict=True)}
        predicted = max(mapping, key=mapping.get)
        result = Prediction(str(uuid.uuid4()), predicted, mapping, mapping[predicted], MODEL_VERSION, columns, (time.perf_counter() - started) * 1000, "valid")
        self._predictions[result.diagnostic_id] = result
        structlog.get_logger("maintiq.intelligence").info("prediction_completed", diagnostic_id=result.diagnostic_id, predicted_fault=predicted, confidence=result.confidence, model_version=MODEL_VERSION)
        return result

    def get(self, diagnostic_id: str) -> Prediction | None:
        return self._predictions.get(diagnostic_id)


model_service = ModelService()
