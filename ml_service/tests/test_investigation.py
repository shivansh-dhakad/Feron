import json
import os
from datetime import UTC, datetime
from uuid import uuid4

import numpy as np
from fastapi.testclient import TestClient

os.environ.setdefault("REDIS_URL", "redis://localhost:6379")
os.environ.setdefault("QDRANT_URL", "http://localhost:6333")
os.environ.setdefault("INVESTIGATION_INTERNAL_TOKEN", "test-only-internal-token-long-enough")

from app.config import Settings, get_settings
from app.diagnostics import Prediction
from app.investigation import InvestigationEngine
from app.investigation_routes import _engines
from app.investigation_schemas import (
    GeneratedAnswer,
    IntentClassification,
    InvestigationRequest,
    InvestigationResult,
)
from app.llm import ProviderError
from app.main import app


class FixtureRag:
    def search(self, _query: str, _organization_id: str, _filters: dict[str, str], rerank: bool = True, authorization_scope: str = "organization"):
        if not rerank:
            raise AssertionError("Investigation retrieval must rerank manuals")
        return [
            {
                "content": "The manual records the inspection history for this bearing.",
                "score": 0.9,
                "citation": {
                    "documentId": str(uuid4()),
                    "documentTitle": "Motor service manual",
                    "pageNumber": 12,
                    "section": "Inspection",
                    "revision": "2",
                    "chunkId": str(uuid4()),
                },
            }
        ], False


class FixtureModelService:
    def predict(self, _signal, _sampling_frequency_hz, _metadata) -> Prediction:
        return Prediction(
            diagnostic_id=str(uuid4()),
            predicted_fault="bearing_fault",
            probabilities={"bearing_fault": 0.82},
            confidence=0.82,
            model_version="test-model",
            feature_columns=[],
            processing_time_ms=1.0,
            validation_status="valid",
        )


class FixtureProvider:
    def __init__(self) -> None:
        self.calls: list[type] = []

    def generate_structured(
        self, _system_prompt: str, user_prompt: str, response_model: type
    ):
        self.calls.append(response_model)
        if response_model is IntentClassification:
            return IntentClassification(
                intent="report",
                requires_sensor_analysis=True,
                requires_report=True,
            )
        prompt = json.loads(user_prompt)
        evidence = prompt["evidence"]
        ids = {item["sourceType"]: item["evidenceId"] for item in evidence}
        manual_id = ids["manual"]
        diagnostic_id = ids["machine_diagnostic"]
        case_id = ids["maintenance_case"]
        return GeneratedAnswer(
            summary="The available records suggest a possible bearing fault.",
            summaryEvidenceIds=[diagnostic_id, manual_id],
            predictedFault="bearing_fault",
            predictedFaultEvidenceIds=[diagnostic_id],
            supportingEvidence=[
                {"finding": "The diagnostic model predicted a bearing fault.", "evidenceIds": [diagnostic_id]}
            ],
            contradictingEvidence=[
                {"finding": "A historical case records a different resolved symptom.", "evidenceIds": [case_id]}
            ],
            rootCauseHypotheses=[
                {
                    "finding": "A bearing-related cause should be considered.",
                    "evidenceIds": [diagnostic_id, manual_id],
                    "uncertainty": "The model output is not physical confirmation.",
                }
            ],
            missingInformation=["Current direct inspection results."],
            suggestedInspections=[
                {"finding": "Review the cited inspection record with a qualified engineer.", "evidenceIds": [manual_id]}
            ],
            limitations=["Available records are incomplete."],
        )


def _request(**overrides) -> InvestigationRequest:
    machine_id = uuid4()
    diagnostic_id = uuid4()
    case_id = uuid4()
    values = {
        "investigationId": uuid4(),
        "userId": uuid4(),
        "organizationId": uuid4(),
        "query": "Investigate the unusual motor vibration",
        "machine": {
            "id": machine_id,
            "name": "Motor 1",
            "category": "ELECTRIC_MOTOR",
            "manufacturer": "Example manufacturer",
            "model": "M-1",
        },
        "diagnostics": [
            {
                "id": diagnostic_id,
                "faultClass": "bearing_fault",
                "confidence": 0.82,
                "createdAt": datetime.now(UTC),
            }
        ],
        "maintenanceCases": [
            {
                "id": case_id,
                "title": "Prior vibration investigation",
                "description": "Historical symptom was recorded.",
                "resolution": "The case was closed after review.",
                "status": "RESOLVED",
            }
        ],
        "machineHistory": [{"id": str(uuid4()), "fileName": "vibration.csv", "status": "READY"}],
        "signal": (0.1 * np.sin(2 * np.pi * 30 * np.arange(2048) / 2048)).tolist(),
        "samplingFrequencyHz": 2048,
        "sensorMetadata": {
            "rpm": 1800,
            "load_pct": 60,
            "power_kw": 15,
            "age_years": 4,
            "temperature_c": 45,
            "machine_type": "pump",
            "bearing_model": "6308",
            "sensor_mount": "bearing_housing",
        },
    }
    values.update(overrides)
    return InvestigationRequest.model_validate(values)


def _settings(**overrides) -> Settings:
    return Settings(
        _env_file=None,
        redis_url="redis://localhost:6379",
        qdrant_url="http://localhost:6333",
        investigation_min_evidence_sources=2,
        **overrides,
    )


def test_langgraph_executes_tools_and_returns_cited_report_draft() -> None:
    provider = FixtureProvider()
    engine = InvestigationEngine(
        _settings(),
        provider,
        FixtureRag(),  # type: ignore[arg-type]
        FixtureModelService(),  # type: ignore[arg-type]
    )

    result = engine.investigate(_request())

    source_types = {item.source_type for item in result.evidence}
    assert {
        "machine_profile",
        "machine_diagnostic",
        "manual",
        "maintenance_case",
        "machine_history",
        "sensor_analysis",
    } <= source_types
    assert result.report is not None
    assert result.report["status"] == "DRAFT"
    assert result.requires_human_approval is True
    assert "not confirmed root causes" in " ".join(result.limitations)
    valid_ids = {item.evidence_id for item in result.evidence}
    assert all(citation.evidence_id in valid_ids for citation in result.source_citations)
    assert result.contradicting_evidence
    assert result.root_cause_hypotheses
    assert provider.calls == [IntentClassification, GeneratedAnswer]


def test_only_short_lived_intent_classification_is_cached() -> None:
    class FixtureCache:
        def __init__(self) -> None:
            self.values: dict[str, object] = {}
            self.categories: list[str] = []

        def get_or_compute(
            self,
            category: str,
            organization_id: str,
            authorization_scope: str,
            key_parts: object,
            _ttl_seconds: int,
            compute,
            **_options,
        ):
            key = json.dumps(
                [category, organization_id, authorization_scope, key_parts],
                sort_keys=True,
            )
            self.categories.append(category)
            if key not in self.values:
                self.values[key] = compute()
            return self.values[key]

    provider = FixtureProvider()
    cache = FixtureCache()
    engine = InvestigationEngine(
        _settings(),
        provider,
        FixtureRag(),  # type: ignore[arg-type]
        FixtureModelService(),  # type: ignore[arg-type]
        cache=cache,  # type: ignore[arg-type]
    )
    request = _request()

    engine.investigate(request)
    engine.investigate(request)

    assert provider.calls == [IntentClassification, GeneratedAnswer, GeneratedAnswer]
    assert cache.categories == ["llm_response", "llm_response"]


def test_workflow_abstains_when_evidence_is_insufficient() -> None:
    provider = FixtureProvider()
    request = _request(diagnostics=[], maintenanceCases=[], machineHistory=[], signal=None, samplingFrequencyHz=None, sensorMetadata=None)
    engine = InvestigationEngine(
        _settings(),
        provider,
        EmptyRag(),  # type: ignore[arg-type]
        FixtureModelService(),  # type: ignore[arg-type]
    )

    result = engine.investigate(request)

    assert result.abstained is True
    assert result.predicted_fault is None
    assert not result.source_citations
    assert provider.calls == [IntentClassification]


def test_unsupported_question_abstains_without_inventing_evidence() -> None:
    provider = FixtureProvider()
    request = _request(
        query="What is the weather tomorrow?",
        diagnostics=[],
        maintenanceCases=[],
        machineHistory=[],
        signal=None,
        samplingFrequencyHz=None,
        sensorMetadata=None,
    )
    engine = InvestigationEngine(
        _settings(),
        provider,
        EmptyRag(),  # type: ignore[arg-type]
        FixtureModelService(),  # type: ignore[arg-type]
    )

    result = engine.investigate(request)

    assert result.abstained is True
    assert result.predicted_fault is None
    assert not result.source_citations
    assert provider.calls == [IntentClassification]


def test_two_chunks_from_one_manual_do_not_meet_independent_source_threshold() -> None:
    class SameManualRag:
        def search(self, _query: str, _organization_id: str, _filters: dict[str, str], rerank: bool = True, authorization_scope: str = "organization"):
            document_id = str(uuid4())
            return [
                {
                    "content": f"Manual excerpt {index}.",
                    "score": 0.8,
                    "citation": {"documentId": document_id, "chunkId": str(uuid4())},
                }
                for index in range(2)
            ], False

    provider = FixtureProvider()
    request = _request(
        diagnostics=[],
        maintenanceCases=[],
        machineHistory=[],
        signal=None,
        samplingFrequencyHz=None,
        sensorMetadata=None,
    )
    engine = InvestigationEngine(
        _settings(),
        provider,
        SameManualRag(),  # type: ignore[arg-type]
        FixtureModelService(),  # type: ignore[arg-type]
    )

    result = engine.investigate(request)

    assert result.abstained is True
    assert provider.calls == [IntentClassification]


class EmptyRag:
    def search(self, _query: str, _organization_id: str, _filters: dict[str, str], rerank: bool = True, authorization_scope: str = "organization"):
        return [], True


def test_workflow_abstains_if_generated_citations_are_unknown() -> None:
    class InvalidCitationProvider(FixtureProvider):
        def generate_structured(self, system_prompt: str, user_prompt: str, response_model: type):
            if response_model is IntentClassification:
                return IntentClassification(intent="diagnosis")
            return GeneratedAnswer(
                summary="Unsupported conclusion.",
                summaryEvidenceIds=["manual:invented"],
            )

    engine = InvestigationEngine(
        _settings(),
        InvalidCitationProvider(),
        FixtureRag(),  # type: ignore[arg-type]
        FixtureModelService(),  # type: ignore[arg-type]
    )
    result = engine.investigate(_request(signal=None, samplingFrequencyHz=None, sensorMetadata=None))
    assert result.abstained is True
    assert "invalid citations" in " ".join(result.limitations)


class FixtureApiEngine:
    called = False

    def investigate(self, request: InvestigationRequest) -> InvestigationResult:
        self.called = True
        return InvestigationResult(
            investigationId=request.investigation_id,
            summary="Insufficient records; abstaining.",
            abstained=True,
            missingInformation=["A diagnostic record is needed."],
        )


def test_authenticated_internal_api_checks_token_and_returns_structured_result() -> None:
    get_settings.cache_clear()
    settings = _settings(
        investigation_internal_token="test-only-internal-token-long-enough"
    )
    app.dependency_overrides[get_settings] = lambda: settings
    engine = FixtureApiEngine()
    key = (settings.llm_provider, settings.llm_model, settings.rag_collection_name)
    _engines[key] = engine  # type: ignore[assignment]
    payload = _request(
        diagnostics=[],
        maintenanceCases=[],
        machineHistory=[],
        signal=None,
        samplingFrequencyHz=None,
        sensorMetadata=None,
    ).model_dump(mode="json", by_alias=True)
    try:
        with TestClient(app) as client:
            denied = client.post("/api/v1/investigations/run", json=payload)
            assert denied.status_code == 401
            assert not engine.called
            accepted = client.post(
                "/api/v1/investigations/run",
                headers={"x-maintiq-internal-token": "test-only-internal-token-long-enough"},
                json=payload,
            )
            assert accepted.status_code == 200
            assert accepted.json()["data"]["abstained"] is True
            assert accepted.json()["data"]["requiresHumanApproval"] is True
            assert engine.called
    finally:
        app.dependency_overrides.clear()
        _engines.pop(key, None)
        get_settings.cache_clear()


def test_rag_api_rejects_requests_without_internal_service_authentication() -> None:
    settings = _settings(
        investigation_internal_token="test-only-internal-token-long-enough"
    )
    app.dependency_overrides[get_settings] = lambda: settings
    try:
        with TestClient(app) as client:
            response = client.post(
                "/api/v1/rag/search",
                json={"query": "pump vibration", "organizationId": str(uuid4())},
            )
        assert response.status_code == 401
    finally:
        app.dependency_overrides.clear()
        get_settings.cache_clear()


def test_investigation_api_returns_service_unavailable_on_provider_failure() -> None:
    class FailedApiEngine:
        def investigate(self, _request: InvestigationRequest) -> InvestigationResult:
            raise ProviderError("provider unavailable")

    get_settings.cache_clear()
    settings = _settings(
        investigation_internal_token="test-only-internal-token-long-enough"
    )
    app.dependency_overrides[get_settings] = lambda: settings
    key = (settings.llm_provider, settings.llm_model, settings.rag_collection_name)
    _engines[key] = FailedApiEngine()  # type: ignore[assignment]
    payload = _request(
        diagnostics=[],
        maintenanceCases=[],
        machineHistory=[],
        signal=None,
        samplingFrequencyHz=None,
        sensorMetadata=None,
    ).model_dump(mode="json", by_alias=True)
    try:
        with TestClient(app) as client:
            response = client.post(
                "/api/v1/investigations/run",
                headers={"x-maintiq-internal-token": "test-only-internal-token-long-enough"},
                json=payload,
            )
        assert response.status_code == 503
        assert (
            response.json()["error"]["message"]
            == "Investigation provider returned an invalid response"
        )
    finally:
        app.dependency_overrides.clear()
        _engines.pop(key, None)
        get_settings.cache_clear()
