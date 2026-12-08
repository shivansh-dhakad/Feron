from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any


class DatasetValidationError(ValueError):
    """Raised when an evaluation dataset is missing provenance or valid labels."""


@dataclass(frozen=True)
class Passage:
    passage_id: str
    document_id: str
    revision: str
    page_number: int | None
    text: str


@dataclass(frozen=True)
class RetrievalCase:
    query_id: str
    question: str
    relevant_passages: dict[str, int]


def read_jsonl(path: Path) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    try:
        with path.open(encoding="utf-8") as source:
            for line_number, raw in enumerate(source, start=1):
                if not raw.strip():
                    continue
                try:
                    value = json.loads(raw)
                except json.JSONDecodeError as exc:
                    raise DatasetValidationError(
                        f"{path}:{line_number}: invalid JSON"
                    ) from exc
                if not isinstance(value, dict):
                    raise DatasetValidationError(
                        f"{path}:{line_number}: each JSONL row must be an object"
                    )
                rows.append(value)
    except OSError as exc:
        raise DatasetValidationError(f"Cannot read dataset {path}: {exc}") from exc
    return rows


def _required_string(row: dict[str, Any], key: str, context: str) -> str:
    value = row.get(key)
    if not isinstance(value, str) or not value.strip():
        raise DatasetValidationError(f"{context}: {key} must be a non-empty string")
    return value.strip()


def _reviewed(row: dict[str, Any], context: str) -> None:
    review = row.get("review")
    if not isinstance(review, dict):
        raise DatasetValidationError(f"{context}: a human review record is required")
    _required_string(review, "reviewer", context)
    reviewed_at = _required_string(review, "reviewed_at", context)
    if review.get("status") != "approved":
        raise DatasetValidationError(f"{context}: review.status must be 'approved'")
    parse_timestamp(reviewed_at, f"{context}.review.reviewed_at")


def load_retrieval_dataset(
    passages_path: Path, queries_path: Path
) -> tuple[list[Passage], list[RetrievalCase]]:
    passage_rows = read_jsonl(passages_path)
    query_rows = read_jsonl(queries_path)
    if not 150 <= len(query_rows) <= 250:
        raise DatasetValidationError(
            f"Retrieval evaluation requires 150-250 reviewed questions; "
            f"found {len(query_rows)}"
        )
    passages: list[Passage] = []
    passage_ids: set[str] = set()
    for index, row in enumerate(passage_rows, start=1):
        context = f"{passages_path}:{index}"
        passage_id = _required_string(row, "passage_id", context)
        if passage_id in passage_ids:
            raise DatasetValidationError(f"{context}: duplicate passage_id {passage_id}")
        page_number = row.get("page_number")
        if page_number is not None and (
            not isinstance(page_number, int) or isinstance(page_number, bool) or page_number < 1
        ):
            raise DatasetValidationError(f"{context}: page_number must be a positive integer")
        passages.append(
            Passage(
                passage_id=passage_id,
                document_id=_required_string(row, "document_id", context),
                revision=_required_string(row, "revision", context),
                page_number=page_number,
                text=_required_string(row, "text", context),
            )
        )
        passage_ids.add(passage_id)
    if not passages:
        raise DatasetValidationError("The retrieval corpus must contain passages")

    cases: list[RetrievalCase] = []
    query_ids: set[str] = set()
    for index, row in enumerate(query_rows, start=1):
        context = f"{queries_path}:{index}"
        query_id = _required_string(row, "query_id", context)
        if query_id in query_ids:
            raise DatasetValidationError(f"{context}: duplicate query_id {query_id}")
        _reviewed(row, context)
        relevant = row.get("relevant_passages")
        if not isinstance(relevant, list) or not relevant:
            raise DatasetValidationError(
                f"{context}: relevant_passages must contain at least one labeled passage"
            )
        labels: dict[str, int] = {}
        for item in relevant:
            if not isinstance(item, dict):
                raise DatasetValidationError(
                    f"{context}: each relevant_passages entry must be an object"
                )
            passage_id = _required_string(item, "passage_id", context)
            grade = item.get("relevance")
            if not isinstance(grade, int) or isinstance(grade, bool) or not 1 <= grade <= 3:
                raise DatasetValidationError(
                    f"{context}: relevance must be an integer from 1 to 3"
                )
            if passage_id not in passage_ids:
                raise DatasetValidationError(
                    f"{context}: unknown relevant passage_id {passage_id}"
                )
            if passage_id in labels:
                raise DatasetValidationError(
                    f"{context}: duplicate relevant passage_id {passage_id}"
                )
            labels[passage_id] = grade
        cases.append(
            RetrievalCase(
                query_id=query_id,
                question=_required_string(row, "question", context),
                relevant_passages=labels,
            )
        )
        query_ids.add(query_id)
    return passages, cases


def parse_timestamp(value: object, context: str) -> datetime:
    if not isinstance(value, str) or not value.strip():
        raise DatasetValidationError(f"{context}: timestamp must be an ISO-8601 string")
    try:
        timestamp = datetime.fromisoformat(value)
    except ValueError as exc:
        raise DatasetValidationError(f"{context}: invalid ISO-8601 timestamp") from exc
    if timestamp.tzinfo is None:
        raise DatasetValidationError(f"{context}: timestamp must include a timezone")
    return timestamp


def validate_ml_holdout(
    records: list[dict[str, Any]],
    manifest: dict[str, Any],
    model_version: str,
    model_classes: list[str],
) -> list[dict[str, Any]]:
    if not records:
        raise DatasetValidationError("The ML holdout dataset is empty")
    if manifest.get("model_version") != model_version:
        raise DatasetValidationError(
            f"Training manifest model_version must match {model_version}"
        )
    training_hash = _required_string(manifest, "training_data_sha256", "manifest")
    if len(training_hash) != 64 or any(
        character not in "0123456789abcdefABCDEF" for character in training_hash
    ):
        raise DatasetValidationError(
            "manifest.training_data_sha256 must be a 64-character SHA-256 digest"
        )
    training_machine_ids = manifest.get("training_machine_ids")
    if (
        not isinstance(training_machine_ids, list)
        or not training_machine_ids
        or any(not isinstance(value, str) or not value.strip() for value in training_machine_ids)
    ):
        raise DatasetValidationError(
            "manifest.training_machine_ids must contain the model's training machines"
        )
    trained_until = parse_timestamp(manifest.get("trained_until"), "manifest.trained_until")
    known_machines = {value.strip() for value in training_machine_ids}
    holdout_machines: set[str] = set()
    for index, row in enumerate(records, start=1):
        context = f"holdout row {index}"
        machine_id = _required_string(row, "machine_id", context)
        if machine_id in known_machines:
            raise DatasetValidationError(
                f"{context}: machine {machine_id} appears in the model training manifest"
            )
        holdout_machines.add(machine_id)
        captured_at = parse_timestamp(row.get("captured_at"), f"{context}.captured_at")
        if captured_at <= trained_until:
            raise DatasetValidationError(
                f"{context}: captured_at must be later than manifest.trained_until"
            )
        if row.get("label") not in model_classes:
            raise DatasetValidationError(
                f"{context}: label must be one of the model's classes"
            )
        if not isinstance(row.get("signal"), list):
            raise DatasetValidationError(f"{context}: signal must be a numeric sample list")
        if not isinstance(row.get("metadata"), dict):
            raise DatasetValidationError(f"{context}: metadata must be an object")
    if not holdout_machines:
        raise DatasetValidationError("The ML holdout contains no distinct machines")
    return records
