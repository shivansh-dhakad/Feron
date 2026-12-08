# ADR 0004: Defer heavy ML dependencies

**Status:** accepted

**Decision.** The intelligence service keeps the heavy model/retrieval stack in the optional `ml` extra. This ADR records the original dependency-staging decision; the current product code uses LightGBM, Sentence Transformers, Qdrant, BM25, and LangGraph, so install the extra when running those capabilities.

**Rationale.** These packages are several gigabytes together, add no value to a service that only reports health, and would slow every install and CI run. The extra pins the intended stack so the choice is recorded.
