import re
import uuid

import structlog
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app import __version__
from app.config import get_settings
from app.health import router as health_router
from app.logging import configure_logging
from app.schemas import ApiError, ApiErrorBody, ApiMeta

_SAFE_ID = re.compile(r"^[A-Za-z0-9_.-]{8,64}$")


def _error(request: Request, status: int, code: str, message: str, details: object = None) -> JSONResponse:
    body = ApiError(
        error=ApiErrorBody(code=code, message=message, details=details),  # type: ignore[arg-type]
        meta=ApiMeta(requestId=getattr(request.state, "request_id", "unknown")),
    )
    return JSONResponse(status_code=status, content=body.model_dump(exclude_none=True))


def create_app() -> FastAPI:
    settings = get_settings()
    configure_logging(settings.log_level, development=settings.app_env == "development")
    log = structlog.get_logger("maintiq.intelligence")

    app = FastAPI(title="MaintIQ Intelligence Service", version=__version__, docs_url="/docs")

    @app.middleware("http")
    async def request_context(request: Request, call_next):  # type: ignore[no-untyped-def]
        incoming = request.headers.get("x-request-id", "")
        request_id = incoming if _SAFE_ID.match(incoming) else str(uuid.uuid4())
        request.state.request_id = request_id
        structlog.contextvars.clear_contextvars()
        structlog.contextvars.bind_contextvars(request_id=request_id)
        response = await call_next(request)
        response.headers["x-request-id"] = request_id
        if not request.url.path.startswith("/health/live"):
            log.info("request", method=request.method, path=request.url.path, status=response.status_code)
        return response

    @app.exception_handler(RequestValidationError)
    async def on_validation(request: Request, exc: RequestValidationError) -> JSONResponse:
        return _error(request, 400, "VALIDATION_ERROR", "Request validation failed", exc.errors())

    @app.exception_handler(StarletteHTTPException)
    async def on_http(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        code = "NOT_FOUND" if exc.status_code == 404 else "INTERNAL_ERROR"
        return _error(request, exc.status_code, code, str(exc.detail))

    @app.exception_handler(Exception)
    async def on_unhandled(request: Request, exc: Exception) -> JSONResponse:
        log.error("unhandled_error", exc_info=exc)
        return _error(request, 500, "INTERNAL_ERROR", "An unexpected error occurred")

    app.include_router(health_router)
    return app


app = create_app()
