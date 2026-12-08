from __future__ import annotations

import hmac
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from fastapi.concurrency import run_in_threadpool

from app.config import Settings, get_settings
from app.diagnostics import model_service
from app.investigation import InvestigationEngine
from app.investigation_schemas import InvestigationRequest, InvestigationResult
from app.llm import ProviderError, create_llm_provider
from app.rag import RagService
from app.rag_routes import service as get_rag_service
from app.schemas import ApiMeta, ApiSuccess

router = APIRouter(prefix="/api/v1/investigations", tags=["investigations"])
_engines: dict[tuple[str, str | None, str], InvestigationEngine] = {}


def get_investigation_engine(
    settings: Annotated[Settings, Depends(get_settings)],
    rag: Annotated[RagService, Depends(get_rag_service)],
) -> InvestigationEngine:
    key = (settings.llm_provider, settings.llm_model, settings.rag_collection_name)
    if key not in _engines:
        _engines[key] = InvestigationEngine(
            settings=settings,
            provider=create_llm_provider(settings),
            rag=rag,
            model_service=model_service,
            cache=rag.cache,
        )
    return _engines[key]


@router.post("/run", response_model=ApiSuccess[InvestigationResult])
async def run_investigation(
    payload: InvestigationRequest,
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
    rag: Annotated[RagService, Depends(get_rag_service)],
    internal_token: Annotated[str | None, Header(alias="x-maintiq-internal-token")] = None,
) -> ApiSuccess[InvestigationResult]:
    configured_token = settings.investigation_internal_token
    if configured_token is None:
        raise HTTPException(status_code=503, detail="Internal investigation access is not configured")
    expected = configured_token.get_secret_value()
    if not internal_token or not hmac.compare_digest(internal_token, expected):
        raise HTTPException(status_code=401, detail="Internal service authentication required")

    engine = get_investigation_engine(settings, rag)
    try:
        result = await run_in_threadpool(engine.investigate, payload)
    except ProviderError as exc:
        raise HTTPException(status_code=503, detail="Investigation provider returned an invalid response") from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail="Investigation dependencies are unavailable") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Investigation input is invalid") from exc
    return ApiSuccess[InvestigationResult](
        data=result,
        meta=ApiMeta(requestId=request.state.request_id),
    )
