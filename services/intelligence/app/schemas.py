"""Response envelopes. Must stay in sync with packages/contracts (api.ts, health.ts)."""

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
