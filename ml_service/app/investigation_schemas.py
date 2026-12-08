from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator


def _camel(name: str) -> str:
    first, *rest = name.split("_")
    return first + "".join(part.capitalize() for part in rest)


class ContractModel(BaseModel):
    model_config = ConfigDict(alias_generator=_camel, populate_by_name=True)


class MachineContext(ContractModel):
    id: UUID
    name: str
    category: str
    manufacturer: str | None = None
    model: str | None = None
    serial_number: str | None = None
    location: str | None = None
    metadata: dict[str, Any] | None = None


class DiagnosticContext(ContractModel):
    id: UUID
    fault_class: str | None = None
    confidence: float | None = Field(default=None, ge=0, le=1)
    result: dict[str, Any] | None = None
    created_at: datetime | None = None


class MaintenanceCaseContext(ContractModel):
    id: UUID
    title: str
    description: str | None = None
    resolution: str | None = None
    status: str
    occurred_at: datetime | None = None


class InvestigationRequest(ContractModel):
    investigation_id: UUID
    user_id: UUID
    organization_id: UUID
    query: str = Field(min_length=3, max_length=4000)
    machine: MachineContext
    diagnostics: list[DiagnosticContext] = Field(default_factory=list, max_length=100)
    maintenance_cases: list[MaintenanceCaseContext] = Field(default_factory=list, max_length=100)
    machine_history: list[dict[str, Any]] = Field(default_factory=list, max_length=100)
    signal: list[float] | None = Field(default=None, min_length=2048, max_length=2048)
    sampling_frequency_hz: int | None = Field(default=None, gt=0)
    sensor_metadata: dict[str, Any] | None = None

    @model_validator(mode="after")
    def validate_sensor_payload(self) -> InvestigationRequest:
        supplied = (self.signal is not None, self.sampling_frequency_hz is not None, self.sensor_metadata is not None)
        if any(supplied) and not all(supplied):
            raise ValueError("signal, samplingFrequencyHz, and sensorMetadata must be supplied together")
        return self


class EvidenceItem(ContractModel):
    evidence_id: str = Field(min_length=1, max_length=240)
    source_type: Literal[
        "machine_profile",
        "machine_diagnostic",
        "manual",
        "maintenance_case",
        "machine_history",
        "sensor_analysis",
    ]
    content: str = Field(min_length=1, max_length=12000)
    citation: dict[str, Any]


class IntentClassification(ContractModel):
    intent: Literal["diagnosis", "troubleshooting", "maintenance_history", "report", "general"]
    requires_sensor_analysis: bool = False
    requires_report: bool = False


class EvidenceFinding(ContractModel):
    finding: str = Field(min_length=1, max_length=2000)
    evidence_ids: list[str] = Field(min_length=1, max_length=10)


class RootCauseHypothesis(EvidenceFinding):
    uncertainty: str = Field(min_length=1, max_length=500)


class GeneratedAnswer(ContractModel):
    summary: str = Field(min_length=1, max_length=4000)
    summary_evidence_ids: list[str] = Field(min_length=1, max_length=10)
    predicted_fault: str | None = Field(default=None, max_length=300)
    predicted_fault_evidence_ids: list[str] = Field(default_factory=list, max_length=10)
    supporting_evidence: list[EvidenceFinding] = Field(default_factory=list, max_length=20)
    contradicting_evidence: list[EvidenceFinding] = Field(default_factory=list, max_length=20)
    root_cause_hypotheses: list[RootCauseHypothesis] = Field(default_factory=list, max_length=10)
    missing_information: list[str] = Field(default_factory=list, max_length=20)
    suggested_inspections: list[EvidenceFinding] = Field(default_factory=list, max_length=20)
    limitations: list[str] = Field(default_factory=list, max_length=20)


class SourceCitation(ContractModel):
    evidence_id: str
    source_type: str
    citation: dict[str, Any]


class InvestigationResult(ContractModel):
    investigation_id: UUID
    summary: str
    summary_evidence_ids: list[str] = Field(default_factory=list)
    predicted_fault: str | None = None
    predicted_fault_evidence_ids: list[str] = Field(default_factory=list)
    supporting_evidence: list[EvidenceFinding] = Field(default_factory=list)
    contradicting_evidence: list[EvidenceFinding] = Field(default_factory=list)
    root_cause_hypotheses: list[RootCauseHypothesis] = Field(default_factory=list)
    missing_information: list[str] = Field(default_factory=list)
    suggested_inspections: list[EvidenceFinding] = Field(default_factory=list)
    source_citations: list[SourceCitation] = Field(default_factory=list)
    evidence: list[EvidenceItem] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)
    abstained: bool = False
    requires_human_approval: Literal[True] = True
    report: dict[str, Any] | None = None
