import os

os.environ.setdefault("REDIS_URL", "redis://localhost:6379")
os.environ.setdefault("QDRANT_URL", "http://localhost:6333")

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.diagnostics import model_service
from app.main import app


def _payload() -> dict[str, object]:
    time = np.arange(2048) / 2048
    return {"signal": (0.1 * np.sin(2 * np.pi * 30 * time)).tolist(), "samplingFrequencyHz": 2048, "metadata": {"rpm": 1800, "load_pct": 60, "power_kw": 15, "age_years": 4, "temperature_c": 45, "machine_type": "pump", "bearing_model": "6308", "sensor_mount": "bearing_housing"}}


def test_models_and_prediction_lifecycle() -> None:
    model_service.load()
    client = TestClient(app)
    models = client.get("/api/v1/models")
    assert models.status_code == 200
    assert models.json()["data"][0]["requiredSampleCount"] == 2048
    prediction = client.post("/api/v1/diagnostics/predict", json=_payload())
    assert prediction.status_code == 201
    data = prediction.json()["data"]
    assert data["validationStatus"] == "valid"
    assert sum(data["classProbabilities"].values()) == pytest.approx(1.0)
    assert client.get(f"/api/v1/diagnostics/{data['diagnosticId']}").status_code == 200


def test_prediction_rejects_wrong_signal_contract() -> None:
    model_service.load()
    client = TestClient(app)
    body = _payload()
    body["samplingFrequencyHz"] = 1024
    response = client.post("/api/v1/diagnostics/predict", json=body)
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
