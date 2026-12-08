from __future__ import annotations

import argparse
import json
from pathlib import Path

from app.evaluation.rag import evaluate_rag, load_rag_cases


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate reviewed MaintIQ RAG responses.")
    parser.add_argument("--cases", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument(
        "--run-ragas",
        action="store_true",
        help="Send evaluation cases to the configured RAGAS evaluator LLM.",
    )
    args = parser.parse_args()
    cases = load_rag_cases(args.cases)
    result = evaluate_rag(cases, include_ragas=args.run_ragas)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(f"Evaluated {len(cases)} reviewed cases; results written to {args.output}")


if __name__ == "__main__":
    main()
