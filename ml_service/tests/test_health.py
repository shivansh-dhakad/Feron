import os

os.environ.setdefault("REDIS_URL", "redis://localhost:6379")
os.environ.setdefault("QDRANT_URL", "http://localhost:6333")
os.environ.setdefault("APP_ENV", "test")

from fastapi.testclient import TestClient

from app.health import get_probes
from app.main import app


async def _ok() -> None:
    return None


async def _fail() -> None:
    raise ConnectionError("connection refused")


client = TestClient(app)


def test_live_returns_envelope() -> None:
    res = client.get("/health/live")
    body = res.json()
    assert res.status_code == 200
    assert body["success"] is True
    assert body["data"]["status"] == "alive"
    assert res.headers["x-request-id"]


def test_ready_ok_when_all_probes_pass() -> None:
    app.dependency_overrides[get_probes] = lambda: [("qdrant", _ok), ("redis", _ok)]
    res = client.get("/health/ready")
    app.dependency_overrides.clear()
    assert res.status_code == 200
    assert res.json()["data"]["status"] == "ready"


def test_ready_503_names_failing_dependency() -> None:
    app.dependency_overrides[get_probes] = lambda: [("qdrant", _ok), ("redis", _fail)]
    res = client.get("/health/ready")
    app.dependency_overrides.clear()
    body = res.json()
    assert res.status_code == 503
    assert body["data"]["status"] == "not_ready"
    failing = [c for c in body["data"]["checks"] if c["status"] == "down"]
    assert failing[0]["name"] == "redis"


def test_unknown_route_uses_error_envelope() -> None:
    res = client.get("/nope")
    assert res.status_code == 404
    assert res.json()["error"]["code"] == "NOT_FOUND"
