from __future__ import annotations

from typing import Any

import redis

from app.cache import RedisCache
from app.config import Settings


class FakePipeline:
    def __init__(self, client: FakeRedis) -> None:
        self.client = client
        self.commands: list[tuple[str, tuple[Any, ...], dict[str, Any]]] = []

    def __getattr__(self, name: str):
        def enqueue(*args: Any, **kwargs: Any) -> FakePipeline:
            self.commands.append((name, args, kwargs))
            return self

        return enqueue

    def execute(self) -> list[Any]:
        return [
            getattr(self.client, name)(*args, **kwargs)
            for name, args, kwargs in self.commands
        ]


class FakeRedis:
    def __init__(self) -> None:
        self.values: dict[str, str] = {}
        self.sets: dict[str, set[str]] = {}
        self.hashes: dict[str, dict[str, float]] = {}

    def pipeline(self) -> FakePipeline:
        return FakePipeline(self)

    def get(self, key: str) -> str | None:
        return self.values.get(key)

    def hgetall(self, key: str) -> dict[str, str]:
        return {field: str(value) for field, value in self.hashes.get(key, {}).items()}

    def set(self, key: str, value: str, *args: Any, **kwargs: Any) -> str | None:
        nx = "NX" in args or kwargs.get("nx")
        if nx and key in self.values:
            return None
        self.values[key] = value
        return "OK"

    def sadd(self, key: str, value: str) -> int:
        values = self.sets.setdefault(key, set())
        before = len(values)
        values.add(value)
        return int(len(values) > before)

    def srem(self, key: str, value: str) -> int:
        values = self.sets.get(key, set())
        before = len(values)
        values.discard(value)
        return int(len(values) < before)

    def smembers(self, key: str) -> set[str]:
        return self.sets.get(key, set()).copy()

    def hincrbyfloat(self, key: str, field: str, amount: float) -> float:
        fields = self.hashes.setdefault(key, {})
        fields[field] = fields.get(field, 0) + float(amount)
        return fields[field]

    def expire(self, _key: str, _seconds: int) -> bool:
        return True

    def delete(self, *keys: str) -> int:
        deleted = 0
        for key in keys:
            deleted += int(self.values.pop(key, None) is not None)
            deleted += int(self.sets.pop(key, None) is not None)
            deleted += int(self.hashes.pop(key, None) is not None)
        return deleted

    def incr(self, key: str) -> int:
        value = int(self.values.get(key, "0")) + 1
        self.values[key] = str(value)
        return value

    def eval(self, _script: str, _numkeys: int, key: str, token: str) -> int:
        if self.values.get(key) == token:
            del self.values[key]
            return 1
        return 0

    def close(self) -> None:
        pass


def _cache() -> RedisCache:
    settings = Settings(
        _env_file=None,
        redis_url="redis://localhost:6379",
        qdrant_url="http://localhost:6333",
    )
    cache = RedisCache(settings)
    cache._redis.close()
    cache._redis = FakeRedis()  # type: ignore[assignment]
    return cache


def test_cache_key_is_deterministic_and_scoped_by_tenant_and_authorization() -> None:
    cache = _cache()
    key = cache._cache_key("hybrid_retrieval", "org-a", "user-a", {"query": "pump"})

    assert key == cache._cache_key("hybrid_retrieval", "org-a", "user-a", {"query": "pump"})
    assert key != cache._cache_key("hybrid_retrieval", "org-b", "user-a", {"query": "pump"})
    assert key != cache._cache_key("hybrid_retrieval", "org-a", "user-b", {"query": "pump"})


def test_cache_records_measured_hit_miss_and_provider_savings() -> None:
    cache = _cache()
    calls = 0

    def compute() -> dict[str, str]:
        nonlocal calls
        calls += 1
        return {"result": "value"}

    first = cache.get_or_compute(
        "embedding", "org-a", "user-a", {"text": "safe"}, 60, compute,
        avoided_provider_call=True,
    )
    second = cache.get_or_compute(
        "embedding", "org-a", "user-a", {"text": "safe"}, 60, compute,
        avoided_provider_call=True,
    )

    assert first == second == {"result": "value"}
    assert calls == 1
    metric_key = cache._metrics_key("org-a", "embedding")
    assert cache._redis.hashes[metric_key]["misses"] == 1  # type: ignore[attr-defined]
    assert cache._redis.hashes[metric_key]["hits"] == 1  # type: ignore[attr-defined]
    assert cache._redis.hashes[metric_key]["avoided_provider_calls"] == 1  # type: ignore[attr-defined]


def test_cache_values_are_isolated_by_organization_and_authorization_scope() -> None:
    cache = _cache()
    calls: list[str] = []

    def compute(value: str) -> dict[str, str]:
        calls.append(value)
        return {"value": value}

    results = [
        cache.get_or_compute(
            "hybrid_retrieval", organization_id, user_id, {"query": "pump"}, 60,
            lambda value=value: compute(value),
        )
        for organization_id, user_id, value in (
            ("org-a", "user-a", "org-a-user-a"),
            ("org-b", "user-a", "org-b-user-a"),
            ("org-a", "user-b", "org-a-user-b"),
        )
    ]

    assert [result["value"] for result in results] == [
        "org-a-user-a",
        "org-b-user-a",
        "org-a-user-b",
    ]
    assert len(calls) == 3


def test_cache_failure_is_recorded_and_falls_back_without_counting_a_miss() -> None:
    class FailingRedis(FakeRedis):
        def get(self, _key: str) -> str | None:
            raise redis.ConnectionError("redis unavailable")

    cache = _cache()
    cache._redis = FailingRedis()  # type: ignore[assignment]
    result = cache.get_or_compute(
        "embedding",
        "org-a",
        "user-a",
        {"query": "pump"},
        60,
        lambda: {"result": "computed"},
    )
    metrics = cache.metrics_snapshot("org-a", "embedding")

    assert result == {"result": "computed"}
    assert metrics["errors"] == 1
    assert metrics.get("misses", 0) == 0


def test_invalidation_removes_cached_values_and_advances_revision() -> None:
    cache = _cache()
    result = cache.get_or_compute(
        "dense_retrieval", "org-a", "user-a", {"revision": "1"}, 60, lambda: ["old"]
    )
    before = cache.generation("dense_retrieval", "org-a")

    removed = cache.invalidate("dense_retrieval", "org-a")
    after = cache.generation("dense_retrieval", "org-a")
    updated = cache.get_or_compute(
        "dense_retrieval", "org-a", "user-a", {"revision": "2"}, 60, lambda: ["new"]
    )

    assert result == ["old"]
    assert removed == 1
    assert before != after
    assert updated == ["new"]
