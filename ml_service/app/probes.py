import asyncio
import time
from collections.abc import Awaitable, Callable

import httpx
import redis.asyncio as aioredis

from app.config import Settings
from app.schemas import DependencyCheck

Probe = tuple[str, Callable[[], Awaitable[None]]]


async def run_probe(name: str, check: Callable[[], Awaitable[None]], timeout: float) -> DependencyCheck:
    started = time.perf_counter()
    try:
        await asyncio.wait_for(check(), timeout=timeout)
    except Exception as exc:  # noqa: BLE001 - any failure means the dependency is down
        message = str(exc) or exc.__class__.__name__
        return DependencyCheck(name=name, status="down", latencyMs=None, error=message)
    return DependencyCheck(
        name=name, status="up", latencyMs=round((time.perf_counter() - started) * 1000, 1)
    )


def build_probes(settings: Settings) -> list[Probe]:
    async def qdrant() -> None:
        headers = {"api-key": settings.qdrant_api_key} if settings.qdrant_api_key else {}
        async with httpx.AsyncClient(timeout=settings.health_probe_timeout_seconds) as client:
            response = await client.get(f"{settings.qdrant_url}/healthz", headers=headers)
            response.raise_for_status()

    async def redis() -> None:
        client = aioredis.from_url(settings.redis_url, socket_connect_timeout=2)
        try:
            await client.ping()
        finally:
            await client.aclose()

    return [("qdrant", qdrant), ("redis", redis)]
