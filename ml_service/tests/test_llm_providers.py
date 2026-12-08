import json

import httpx
import pytest
from pydantic import BaseModel

from app.config import Settings
from app.llm import GeminiProvider, OllamaProvider, OpenAIProvider, ProviderError


class StructuredOutput(BaseModel):
    value: int


def _settings(**overrides: object) -> Settings:
    return Settings(
        _env_file=None,
        redis_url="redis://localhost:6379",
        qdrant_url="http://localhost:6333",
        **overrides,
    )


@pytest.mark.parametrize(
    ("provider_type", "settings", "expected_path", "expected_auth_header"),
    [
        (OpenAIProvider, {"openai_api_key": "test-key"}, "/chat/completions", "authorization"),
        (GeminiProvider, {"gemini_api_key": "test-key"}, ":generateContent", "x-goog-api-key"),
        (OllamaProvider, {}, "/api/chat", None),
    ],
)
def test_provider_adapters_return_pydantic_structured_outputs(
    provider_type: type[OpenAIProvider] | type[GeminiProvider] | type[OllamaProvider],
    settings: dict[str, object],
    expected_path: str,
    expected_auth_header: str | None,
) -> None:
    seen: list[httpx.Request] = []

    def handle(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        if expected_auth_header:
            assert request.headers[expected_auth_header]
        if provider_type is OpenAIProvider:
            body = {"choices": [{"message": {"content": '{"value": 7}'}}]}
        elif provider_type is GeminiProvider:
            body = {"candidates": [{"content": {"parts": [{"text": '{"value": 7}'}]}}]}
        else:
            body = {"message": {"content": '{"value": 7}'}}
        return httpx.Response(200, json=body)

    provider = provider_type(_settings(**settings), httpx.MockTransport(handle))
    result = provider.generate_structured("system", "user", StructuredOutput)
    assert result == StructuredOutput(value=7)
    assert len(seen) == 1
    assert expected_path in str(seen[0].url)
    body = json.loads(seen[0].content)
    if provider_type is OpenAIProvider:
        assert body["temperature"] == 0
    elif provider_type is GeminiProvider:
        assert body["generationConfig"]["temperature"] == 0
    else:
        assert body["options"]["temperature"] == 0


def test_provider_rejects_malformed_structured_output() -> None:
    transport = httpx.MockTransport(
        lambda _request: httpx.Response(
            200, json={"message": {"content": '{"value": "not-an-integer"}'}}
        )
    )
    provider = OllamaProvider(_settings(), transport)
    with pytest.raises(ProviderError, match="invalid structured output"):
        provider.generate_structured("system", "user", StructuredOutput)
