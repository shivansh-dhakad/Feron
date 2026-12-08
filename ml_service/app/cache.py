from __future__ import annotations

import hashlib
import json
import time
from collections.abc import Callable
from collections.abc import Set as AbstractSet
from typing import Any, Protocol, TypeVar, cast

import redis
import structlog

from app.config import Settings

CacheCategory = str
T = TypeVar("T")
_CACHE_TTL_SECONDS = 60 * 60 * 24 * 30
_METRIC_TTL_SECONDS = 60 * 60 * 24 * 90
_LOCK_RELEASE = """
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
end
return 0
"""


class _SyncPipeline(Protocol):
    def hincrbyfloat(self, name: str, key: str, amount: float) -> Any: ...
    def expire(self, name: str, time: int) -> Any: ...
    def set(self, name: str, value: str, ex: int) -> Any: ...
    def sadd(self, name: str, *values: str) -> Any: ...
    def execute(self) -> list[Any]: ...


class _SyncRedis(Protocol):
    def get(self, name: str) -> str | None: ...
    def hgetall(self, name: str) -> dict[str, str]: ...
    def set(
        self, name: str, value: str, nx: bool = False, ex: int | None = None
    ) -> str | None: ...
    def srem(self, name: str, *values: str) -> int: ...
    def pipeline(self) -> _SyncPipeline: ...
    def eval(self, script: str, numkeys: int, *keys_and_args: str | int) -> int: ...
    def smembers(self, name: str) -> AbstractSet[str]: ...
    def delete(self, *names: str) -> int: ...
    def incr(self, name: str) -> int: ...
    def close(self) -> None: ...


class CacheBackend(Protocol):
    def get_or_compute(
        self,
        category: CacheCategory,
        organization_id: str,
        authorization_scope: str,
        key_parts: object,
        ttl_seconds: int,
        compute: Callable[[], T],
        *,
        avoided_provider_call: bool = False,
    ) -> T: ...

    def invalidate(self, category: CacheCategory, organization_id: str) -> int: ...

    def generation(self, category: CacheCategory, organization_id: str) -> str: ...

    def close(self) -> None: ...


def _digest(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _canonical_json(value: object) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


class RedisCache:
    """Organization-scoped Redis cache with measured activity and distributed fill locks."""

    def __init__(self, settings: Settings) -> None:
        self._redis = cast(
            _SyncRedis,
            redis.Redis.from_url(
                settings.redis_url,
                decode_responses=True,
                socket_connect_timeout=1,
                socket_timeout=2,
            ),
        )
        self._log = structlog.get_logger("maintiq.cache")

    def _cache_key(
        self,
        category: CacheCategory,
        organization_id: str,
        authorization_scope: str,
        key_parts: object,
    ) -> str:
        digest = _digest(_canonical_json(key_parts))
        return (
            f"maintiq:cache:{category}:{_digest(organization_id)}:"
            f"{_digest(authorization_scope)}:{digest}"
        )

    @staticmethod
    def _org_hash(organization_id: str) -> str:
        return _digest(organization_id)

    def _metrics_key(self, organization_id: str, category: CacheCategory) -> str:
        return f"maintiq:cache:metrics:{self._org_hash(organization_id)}:{category}"

    def _index_key(self, organization_id: str, category: CacheCategory) -> str:
        return f"maintiq:cache:index:{self._org_hash(organization_id)}:{category}"

    def _generation_key(self, organization_id: str, category: CacheCategory) -> str:
        return f"maintiq:cache:generation:{self._org_hash(organization_id)}:{category}"

    def _record(
        self,
        organization_id: str,
        category: CacheCategory,
        event: str,
        latency_ms: float = 0.0,
        avoided_provider_call: bool = False,
        event_count: int = 1,
    ) -> None:
        now = int(time.time())
        bucket = now // 900
        metric_fields: dict[str, int | float] = {event: event_count}
        if event in {"hits", "misses"}:
            metric_fields["latency_total_ms"] = latency_ms
            metric_fields["latency_samples"] = 1
        if avoided_provider_call:
            metric_fields["avoided_provider_calls"] = 1
        pipe = self._redis.pipeline()
        metrics_key = self._metrics_key(organization_id, category)
        timeseries_key = (
            f"maintiq:cache:timeseries:{self._org_hash(organization_id)}:"
            f"{category}:{bucket}"
        )
        for key in (metrics_key, timeseries_key):
            for field, value in metric_fields.items():
                pipe.hincrbyfloat(key, field, value)
            pipe.expire(key, _METRIC_TTL_SECONDS)
        pipe.execute()

    def _cache_error(
        self,
        organization_id: str,
        category: CacheCategory,
        error: Exception,
    ) -> None:
        self._log.warning(
            "cache_operation_failed",
            category=category,
            organization_hash=self._org_hash(organization_id),
            error_type=type(error).__name__,
        )
        try:
            self._record(organization_id, category, "errors")
        except redis.RedisError as metrics_error:
            self._log.warning(
                "cache_error_metric_failed",
                category=category,
                error_type=type(metrics_error).__name__,
            )

    def get_or_compute(
        self,
        category: CacheCategory,
        organization_id: str,
        authorization_scope: str,
        key_parts: object,
        ttl_seconds: int,
        compute: Callable[[], T],
        *,
        avoided_provider_call: bool = False,
    ) -> T:
        if ttl_seconds <= 0:
            raise ValueError("Cache TTL must be positive")

        started = time.perf_counter()
        key = ""
        lock_key = ""
        lock_token = ""
        has_lock = False
        try:
            generation = self._redis.get(self._generation_key(organization_id, category)) or "0"
            key = f"{self._cache_key(category, organization_id, authorization_scope, key_parts)}:{generation}"
            lock_key = f"{key}:lock"
            raw = self._redis.get(key)
            if raw is not None:
                value = cast(T, json.loads(raw))
                self._record(
                    organization_id,
                    category,
                    "hits",
                    (time.perf_counter() - started) * 1000,
                    avoided_provider_call,
                )
                return value
            self._redis.srem(self._index_key(organization_id, category), key)
            lock_token = _digest(f"{time.time_ns()}:{key}")
            has_lock = bool(self._redis.set(lock_key, lock_token, nx=True, ex=120))
            if not has_lock:
                deadline = time.monotonic() + 120
                while time.monotonic() < deadline:
                    time.sleep(0.05)
                    raw = self._redis.get(key)
                    if raw is not None:
                        value = cast(T, json.loads(raw))
                        self._record(
                            organization_id,
                            category,
                            "hits",
                            (time.perf_counter() - started) * 1000,
                            avoided_provider_call,
                        )
                        return value
                    has_lock = bool(self._redis.set(lock_key, lock_token, nx=True, ex=120))
                    if has_lock:
                        break
                if not has_lock:
                    raise TimeoutError("Timed out waiting for a cache fill")
            self._record(
                organization_id,
                category,
                "misses",
                (time.perf_counter() - started) * 1000,
            )
        except (redis.RedisError, TimeoutError, json.JSONDecodeError) as exc:
            if has_lock and lock_token:
                try:
                    self._redis.eval(_LOCK_RELEASE, 1, lock_key, lock_token)
                except redis.RedisError as lock_error:
                    self._cache_error(organization_id, category, lock_error)
            self._cache_error(organization_id, category, exc)
            return compute()

        try:
            value = compute()
        except Exception:
            try:
                self._redis.eval(_LOCK_RELEASE, 1, lock_key, lock_token)
            except redis.RedisError as cache_error:
                self._cache_error(organization_id, category, cache_error)
            raise

        try:
            encoded = _canonical_json(value)
            index_key = self._index_key(organization_id, category)
            pipe = self._redis.pipeline()
            pipe.set(key, encoded, ex=ttl_seconds)
            pipe.sadd(index_key, key)
            pipe.expire(index_key, _CACHE_TTL_SECONDS)
            pipe.execute()
        except (redis.RedisError, TypeError, ValueError) as exc:
            self._cache_error(organization_id, category, exc)
        finally:
            try:
                self._redis.eval(_LOCK_RELEASE, 1, lock_key, lock_token)
            except redis.RedisError as exc:
                self._cache_error(organization_id, category, exc)
        return value

    def invalidate(self, category: CacheCategory, organization_id: str) -> int:
        index_key = self._index_key(organization_id, category)
        try:
            self._redis.incr(self._generation_key(organization_id, category))
            keys: list[str] = list(self._redis.smembers(index_key))
            removed = 0
            for offset in range(0, len(keys), 500):
                result = self._redis.delete(*keys[offset : offset + 500])
                removed += int(result)
            self._redis.delete(index_key)
            if removed:
                self._record(
                    organization_id, category, "evictions", event_count=removed
                )
            return removed
        except redis.RedisError as exc:
            self._cache_error(organization_id, category, exc)
            return 0

    def generation(self, category: CacheCategory, organization_id: str) -> str:
        try:
            return self._redis.get(
                f"maintiq:cache:generation:{self._org_hash(organization_id)}:{category}"
            ) or "0"
        except redis.RedisError as exc:
            self._cache_error(organization_id, category, exc)
            return f"unavailable-{time.time_ns()}"

    def metrics_snapshot(
        self, organization_id: str, category: CacheCategory
    ) -> dict[str, float]:
        try:
            values = self._redis.hgetall(self._metrics_key(organization_id, category))
        except redis.RedisError as exc:
            self._cache_error(organization_id, category, exc)
            raise
        return {key: float(value) for key, value in values.items()}

    def close(self) -> None:
        self._redis.close()
