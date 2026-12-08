from __future__ import annotations

import os
from collections.abc import Sequence
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from app.evaluation.datasets import DatasetValidationError, _required_string, _reviewed, read_jsonl


def load_rag_cases(path: Path) -> list[dict[str, Any]]:
    rows = read_jsonl(path)
    if not 150 <= len(rows) <= 250:
        raise DatasetValidationError(
            f"RAG evaluation requires 150-250 reviewed cases; found {len(rows)}"
        )
    ids: set[str] = set()
    for index, row in enumerate(rows, start=1):
        context = f"{path}:{index}"
        case_id = _required_string(row, "case_id", context)
        if case_id in ids:
            raise DatasetValidationError(f"{context}: duplicate case_id {case_id}")
        _reviewed(row, context)
        _required_string(row, "question", context)
        _required_string(row, "answer", context)
        _required_string(row, "reference_answer", context)
        contexts = row.get("retrieved_contexts")
        if not isinstance(contexts, list) or any(
            not isinstance(value, str) or not value.strip() for value in contexts
        ):
            raise DatasetValidationError(
                f"{context}: retrieved_contexts must be a list of non-empty strings"
            )
        for field in ("expected_citation_ids", "actual_citation_ids"):
            values = row.get(field)
            if not isinstance(values, list) or any(
                not isinstance(value, str) or not value.strip() for value in values
            ):
                raise DatasetValidationError(f"{context}: {field} must be a string list")
        review = row["review"]
        for field in ("factual_correctness", "citation_correctness"):
            if not isinstance(review.get(field), bool):
                raise DatasetValidationError(
                    f"{context}: review.{field} must be a manually reviewed boolean"
                )
        ids.add(case_id)
    return rows


def _citation_scores(rows: Sequence[dict[str, Any]]) -> tuple[float, float]:
    true_positive = false_positive = false_negative = 0
    for row in rows:
        expected = set(row["expected_citation_ids"])
        actual = set(row["actual_citation_ids"])
        true_positive += len(expected & actual)
        false_positive += len(actual - expected)
        false_negative += len(expected - actual)
    precision_denominator = true_positive + false_positive
    recall_denominator = true_positive + false_negative
    precision = true_positive / precision_denominator if precision_denominator else 1.0
    recall = true_positive / recall_denominator if recall_denominator else 1.0
    return precision, recall


def manual_rag_metrics(rows: Sequence[dict[str, Any]]) -> dict[str, Any]:
    if not rows:
        raise ValueError("RAG evaluation requires reviewed cases")
    citation_precision, citation_recall = _citation_scores(rows)
    return {
        "case_count": len(rows),
        "human_factual_correctness_rate": sum(
            bool(row["review"]["factual_correctness"]) for row in rows
        )
        / len(rows),
        "human_citation_correctness_rate": sum(
            bool(row["review"]["citation_correctness"]) for row in rows
        )
        / len(rows),
        "citation_precision": citation_precision,
        "citation_recall": citation_recall,
    }


def run_ragas(rows: Sequence[dict[str, Any]]) -> dict[str, float]:
    if not rows:
        raise ValueError("RAGAS evaluation requires reviewed cases")
    try:
        from langchain_openai import ChatOpenAI, OpenAIEmbeddings  # type: ignore[import-not-found]
        from ragas import EvaluationDataset, evaluate  # type: ignore[import-not-found]
        from ragas.embeddings import LangchainEmbeddingsWrapper  # type: ignore[import-not-found]
        from ragas.llms import LangchainLLMWrapper  # type: ignore[import-not-found]
        from ragas.metrics import (  # type: ignore[import-not-found]  # pyright: ignore[reportMissingImports]
            FactualCorrectness,
            Faithfulness,
            LLMContextPrecisionWithReference,
            LLMContextRecall,
            ResponseRelevancy,
        )
    except ImportError as exc:
        raise RuntimeError(
            "RAGAS evaluation dependencies are missing; install ml_service "
            "with the [evaluation] extra"
        ) from exc

    api_key = os.environ.get("RAGAS_API_KEY") or os.environ.get("OPENAI_API_KEY")
    if not api_key:
        raise RuntimeError(
            "Set RAGAS_API_KEY or OPENAI_API_KEY before explicitly running RAGAS"
        )
    base_url = os.environ.get("RAGAS_BASE_URL")
    model = os.environ.get("RAGAS_MODEL", "gpt-4o-mini")
    embedding_model = os.environ.get("RAGAS_EMBEDDING_MODEL", "text-embedding-3-small")
    chat_kwargs: dict[str, Any] = {"model": model, "api_key": api_key, "temperature": 0}
    embedding_kwargs: dict[str, Any] = {"model": embedding_model, "api_key": api_key}
    if base_url:
        chat_kwargs["base_url"] = base_url
        embedding_kwargs["base_url"] = base_url
    evaluator_llm = LangchainLLMWrapper(ChatOpenAI(**chat_kwargs))
    evaluator_embeddings = LangchainEmbeddingsWrapper(
        OpenAIEmbeddings(**embedding_kwargs)
    )
    samples = [
        {
            "user_input": row["question"],
            "response": row["answer"],
            "retrieved_contexts": row["retrieved_contexts"],
            "reference": row["reference_answer"],
        }
        for row in rows
    ]
    evaluation_dataset = EvaluationDataset.from_list(samples)
    result = evaluate(
        dataset=evaluation_dataset,
        metrics=[
            Faithfulness(llm=evaluator_llm),
            FactualCorrectness(llm=evaluator_llm),
            LLMContextPrecisionWithReference(llm=evaluator_llm),
            LLMContextRecall(llm=evaluator_llm),
            ResponseRelevancy(llm=evaluator_llm, embeddings=evaluator_embeddings),
        ],
        llm=evaluator_llm,
        embeddings=evaluator_embeddings,
    )
    frame = result.to_pandas()
    return {
        str(column): float(frame[column].mean())
        for column in frame.columns
        if column in {
            "faithfulness",
            "factual_correctness",
            "context_precision",
            "context_recall",
            "answer_relevancy",
            "response_relevancy",
        }
    }


def evaluate_rag(rows: Sequence[dict[str, Any]], include_ragas: bool) -> dict[str, Any]:
    result: dict[str, Any] = {
        "status": "measured",
        "run_at": datetime.now(UTC).isoformat(),
        "manual_review": manual_rag_metrics(rows),
        "ragas_metrics": None,
    }
    if include_ragas:
        result["ragas_metrics"] = run_ragas(rows)
    return result
