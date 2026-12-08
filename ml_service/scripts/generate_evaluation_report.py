from __future__ import annotations

import argparse
import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
RESULTS = ROOT / "ml_service" / "evaluation" / "results"
COMPONENTS = {
    "retrieval": "retrieval.json",
    "RAG": "rag.json",
    "ML": "ml.json",
    "Cache": "cache.json",
}


def _read_result(path: Path) -> dict[str, Any] | None:
    if not path.is_file():
        return None
    try:
        result = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ValueError(f"Cannot read evaluation result {path}: {exc}") from exc
    if not isinstance(result, dict):
        raise TypeError(f"Evaluation result {path} must be a JSON object")
    return result


def render_report(results_dir: Path = RESULTS) -> str:
    lines = [
        "# MaintIQ Phase 10 Evaluation Report",
        "",
        f"Generated: {datetime.now(UTC).isoformat()}",
        "",
        (
            "Only persisted evaluator outputs are reported as measurements. Missing result files "
            "are shown as not measured; no scores are inferred or substituted."
        ),
        "",
    ]
    for component, filename in COMPONENTS.items():
        path = results_dir / filename
        display_path = (
            f"ml_service/evaluation/results/{filename}"
            if results_dir == RESULTS
            else filename
        )
        result = _read_result(path)
        lines.extend([f"## {component}", ""])
        if result is None:
            lines.append(f"**Not measured:** no result file at `{display_path}`.")
            lines.append("")
            continue
        if result.get("status") != "measured":
            lines.append(f"**Not measured:** result status is `{result.get('status')}`.")
            lines.append("")
            continue
        lines.append(f"Result file: `{display_path}`")
        for field in ("run_at", "query_count", "passage_count", "sample_count", "case_count", "model_version"):
            if field in result:
                lines.append(f"- {field}: {result[field]}")
        for field in ("metrics", "manual_review", "ragas_metrics", "cache_enabled", "cache_disabled"):
            if field in result:
                lines.append(f"- {field}:")
                lines.extend(
                    f"  - `{key}`: `{json.dumps(value, sort_keys=True)}`"
                    for key, value in result[field].items()
                ) if isinstance(result[field], dict) else lines.append(
                    f"  - `{json.dumps(result[field], sort_keys=True)}`"
                )
        if "measurement_note" in result:
            lines.append(f"- note: {result['measurement_note']}")
        lines.append("")
    lines.extend(
        [
            "## Evidence limitations",
            "",
            (
                "A reproducible score requires the source dataset, model/configuration versions, "
                "and the corresponding result JSON. Human-verified labels must be supplied by "
                "reviewers; the evaluators reject missing labels and incomplete leakage provenance."
            ),
            "",
        ]
    )
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate a report from measured evaluator outputs.")
    parser.add_argument(
        "--results",
        type=Path,
        default=RESULTS,
        help="Directory containing retrieval.json, rag.json, ml.json, and cache.json.",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=ROOT / "docs" / "phase10-evaluation-report.md",
    )
    args = parser.parse_args()
    report = render_report(args.results)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(report, encoding="utf-8")
    print(f"Evaluation report written to {args.output}")


if __name__ == "__main__":
    main()
