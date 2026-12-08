from __future__ import annotations

import argparse
import json
from pathlib import Path

from app.config import get_settings
from app.evaluation.datasets import load_retrieval_dataset
from app.evaluation.retrieval import evaluate_retrieval


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate MaintIQ retrieval strategies.")
    parser.add_argument("--passages", type=Path, required=True)
    parser.add_argument("--queries", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    passages, cases = load_retrieval_dataset(args.passages, args.queries)
    settings = get_settings()
    result = evaluate_retrieval(
        passages,
        cases,
        settings.rag_embedding_model,
        settings.rag_reranker_model,
    )
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(f"Measured {len(cases)} reviewed queries; results written to {args.output}")


if __name__ == "__main__":
    main()
