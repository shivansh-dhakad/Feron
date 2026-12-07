import asyncio
import time
from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response

from app import __version__
from app.config import Settings, get_settings
from app.probes import Probe, build_probes, run_probe
from app.schemas import ApiMeta, ApiSuccess, LivenessData, ReadinessData

SERVICE = "maintiq-intelligence"
_started = time.monotonic()
router = APIRouter(prefix="/health", tags=["health"])


def get_probes(settings: Annotated[Settings, Depends(get_settings)]) -> list[Probe]:
    return build_probes(settings)


def _meta(request: Request) -> ApiMeta:
    return ApiMeta(requestId=request.state.request_id)


@router.get("/live", response_model=ApiSuccess[LivenessData])
async def live(request: Request) -> ApiSuccess[LivenessData]:
    data = LivenessData(
        service=SERVICE, version=__version__, uptimeSeconds=int(time.monotonic() - _started)
    )
    return ApiSuccess[LivenessData](data=data, meta=_meta(request))


@router.get("/ready", response_model=ApiSuccess[ReadinessData])
async def ready(
    request: Request,
    response: Response,
    settings: Annotated[Settings, Depends(get_settings)],
    probes: Annotated[list[Probe], Depends(get_probes)],
) -> ApiSuccess[ReadinessData]:
    checks = await asyncio.gather(
        *(run_probe(name, fn, settings.health_probe_timeout_seconds) for name, fn in probes)
    )
    all_up = all(c.status == "up" for c in checks)
    if not all_up:
        response.status_code = 503
    data = ReadinessData(
        status="ready" if all_up else "not_ready",
        service=SERVICE,
        version=__version__,
        checks=list(checks),
    )
    return ApiSuccess[ReadinessData](data=data, meta=_meta(request))
