from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request

from app.diagnostics import ModelService, model_service
from app.internal_auth import require_internal_token
from app.schemas import ApiMeta, ApiSuccess, ModelInfo

router = APIRouter(
    prefix="/api/v1/models",
    tags=["models"],
    dependencies=[Depends(require_internal_token)],
)


def get_model_service() -> ModelService:
    return model_service


@router.get("", response_model=ApiSuccess[list[ModelInfo]])
async def models(request: Request, service: Annotated[ModelService, Depends(get_model_service)]) -> ApiSuccess[list[ModelInfo]]:
    if not service.loaded:
        raise HTTPException(status_code=503, detail="Model is unavailable")
    return ApiSuccess[list[ModelInfo]](data=[ModelInfo(**service.model_info())], meta=ApiMeta(requestId=request.state.request_id))
