"""Shared authentication for internal service routes."""

from __future__ import annotations

import hmac
from typing import Annotated

from fastapi import Depends, Header, HTTPException

from app.config import Settings, get_settings


async def require_internal_token(
    settings: Annotated[Settings, Depends(get_settings)],
    internal_token: Annotated[str | None, Header(alias="x-feron-internal-token")] = None,
) -> None:
    """Reject a request that does not carry the configured service token."""
    configured_token = settings.investigation_internal_token
    if configured_token is None:
        raise HTTPException(status_code=503, detail="Internal service access is not configured")
    if not internal_token or not hmac.compare_digest(
        internal_token, configured_token.get_secret_value()
    ):
        raise HTTPException(status_code=401, detail="Internal service authentication required")
