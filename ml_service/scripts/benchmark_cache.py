from __future__ import annotations

import argparse
import json
from pathlib import Path

from app.config import get_settings
from app.evaluation.cache import benchmark_retrieval_cache
from app.evaluation.datasets import load_retrieval_dataset


def main() -> None:
    parser = argparse.ArgumentParser(description="Compare cached and uncached MaintIQ retrieval.")
    parser.add_argument("--passages", type=Path, required=True)
    parser.add_argument("--queries", type=Path, required=True)
    parser.add_argument("--repetitions", type=int, default=2)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    passages, cases = load_retrieval_dataset(args.passages, args.queries)
    settings = get_settings()
    result = benchmark_retrieval_cache(
        passages,
        cases,
        settings,
        repetitions=args.repetitions,
    )
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(f"Measured {len(cases)} reviewed queries; results written to {args.output}")


if __name__ == "__main__":
    main()
