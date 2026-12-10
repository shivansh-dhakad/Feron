from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request

from app.diagnostics import ModelService
from app.internal_auth import require_internal_token
from app.model_routes import get_model_service
from app.schemas import ApiMeta, ApiSuccess, PredictionData, PredictionRequest

router = APIRouter(
    prefix="/api/v1/diagnostics",
    tags=["diagnostics"],
    dependencies=[Depends(require_internal_token)],
)


def _data(result: object) -> PredictionData:
    value = result  # keeps response construction separate from inference internals
    return PredictionData(diagnosticId=value.diagnostic_id, predictedFault=value.predicted_fault, classProbabilities=value.probabilities, confidence=value.confidence, modelVersion=value.model_version, featureInformation={"columns": value.feature_columns, "sampleCount": 2048, "samplingFrequencyHz": 2048}, processingTimeMs=value.processing_time_ms, validationStatus=value.validation_status)


@router.post("/predict", response_model=ApiSuccess[PredictionData], status_code=201)
async def predict(request: Request, payload: PredictionRequest, service: Annotated[ModelService, Depends(get_model_service)]) -> ApiSuccess[PredictionData]:
    try:
        result = service.predict(payload.signal, payload.samplingFrequencyHz, payload.metadata.model_dump())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail="Model is unavailable") from exc
    return ApiSuccess[PredictionData](data=_data(result), meta=ApiMeta(requestId=request.state.request_id))


@router.get("/{diagnostic_id}", response_model=ApiSuccess[PredictionData])
async def get_prediction(diagnostic_id: str, request: Request, service: Annotated[ModelService, Depends(get_model_service)]) -> ApiSuccess[PredictionData]:
    result = service.get(diagnostic_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Diagnostic not found")
    return ApiSuccess[PredictionData](data=_data(result), meta=ApiMeta(requestId=request.state.request_id))
