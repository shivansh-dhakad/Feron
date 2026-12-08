"""Response envelopes. Must stay in sync with shared (api.ts, health.ts)."""

from datetime import UTC, datetime
from typing import Generic, Literal, TypeVar

from pydantic import BaseModel, Field

T = TypeVar("T")

ErrorCode = Literal[
    "VALIDATION_ERROR",
    "UNAUTHENTICATED",
    "FORBIDDEN",
    "NOT_FOUND",
    "CONFLICT",
    "PAYLOAD_TOO_LARGE",
    "RATE_LIMITED",
    "UPSTREAM_TIMEOUT",
    "UPSTREAM_UNAVAILABLE",
    "INTERNAL_ERROR",
]


class ApiMeta(BaseModel):
    requestId: str
    timestamp: str = Field(
        default_factory=lambda: datetime.now(UTC).isoformat().replace("+00:00", "Z")
    )


class ApiSuccess(BaseModel, Generic[T]):
    success: Literal[True] = True
    data: T
    meta: ApiMeta


class ApiErrorBody(BaseModel):
    code: ErrorCode
    message: str
    details: object | None = None


class ApiError(BaseModel):
    success: Literal[False] = False
    error: ApiErrorBody
    meta: ApiMeta


class DependencyCheck(BaseModel):
    name: str
    status: Literal["up", "down"]
    latencyMs: float | None
    error: str | None = None


class LivenessData(BaseModel):
    status: Literal["alive"] = "alive"
    service: str
    version: str
    uptimeSeconds: int


class ReadinessData(BaseModel):
    status: Literal["ready", "not_ready"]
    service: str
    version: str
    checks: list[DependencyCheck]


class MachineMetadata(BaseModel):
    rpm: float = Field(gt=0, le=10000)
    load_pct: float = Field(ge=0, le=100)
    power_kw: float = Field(gt=0, le=10000)
    age_years: float = Field(ge=0, le=100)
    temperature_c: float = Field(ge=-40, le=200)
    machine_type: str = Field(min_length=1, max_length=64)
    bearing_model: str = Field(min_length=1, max_length=32)
    sensor_mount: str = Field(min_length=1, max_length=64)


class PredictionRequest(BaseModel):
    signal: list[float] = Field(min_length=2048, max_length=2048)
    samplingFrequencyHz: int
    metadata: MachineMetadata


class PredictionData(BaseModel):
    diagnosticId: str
    predictedFault: Literal["healthy", "bearing_fault", "imbalance", "looseness", "misalignment"]
    classProbabilities: dict[str, float]
    confidence: float = Field(ge=0, le=1)
    modelVersion: str
    featureInformation: dict[str, object]
    processingTimeMs: float
    validationStatus: Literal["valid"]


class ModelInfo(BaseModel):
    version: str
    architecture: str
    samplingFrequencyHz: int
    requiredSampleCount: int
    classes: list[str]
    featureColumns: list[str]
    supportedMachineCategories: list[str]


class RagSearchRequest(BaseModel):
    query: str = Field(min_length=3, max_length=4000)
    organizationId: str = Field(min_length=1, max_length=100)
    metadataFilters: dict[str, str] = Field(default_factory=dict)
    rerank: bool = True
