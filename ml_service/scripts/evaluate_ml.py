from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

from app.diagnostics import MODEL_VERSION, ModelService
from app.evaluation.datasets import (
    DatasetValidationError,
    read_jsonl,
    validate_ml_holdout,
)
from app.evaluation.ml import evaluate_ml


def _read_manifest(path: Path) -> dict[str, Any]:
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise DatasetValidationError(f"Cannot read training manifest {path}: {exc}") from exc
    if not isinstance(value, dict):
        raise DatasetValidationError("Training manifest must be a JSON object")
    return value


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate Factory Doctor on a leakage-checked holdout.")
    parser.add_argument("--holdout", type=Path, required=True)
    parser.add_argument("--training-manifest", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()

    service = ModelService()
    service.load()
    model_info = service.model_info()
    manifest = _read_manifest(args.training_manifest)
    records = validate_ml_holdout(
        read_jsonl(args.holdout),
        manifest,
        MODEL_VERSION,
        [str(label) for label in model_info["classes"]],
    )
    result = evaluate_ml(records, service)
    result["training_provenance"] = {
        "training_data_sha256": manifest["training_data_sha256"],
        "trained_until": manifest["trained_until"],
        "machine_level_holdout": True,
        "temporal_holdout": True,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(f"Measured {len(records)} holdout records; results written to {args.output}")


if __name__ == "__main__":
    main()
