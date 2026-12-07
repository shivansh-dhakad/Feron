# ADR 0004: Defer heavy ML dependencies

**Status:** accepted

**Decision.** The intelligence service installs only FastAPI, Pydantic, httpx, redis and structlog in Phase 1. PyTorch, LightGBM, Sentence Transformers, qdrant-client, rank-bm25 and LangGraph are declared as the optional `ml` extra and installed when the phases that use them begin.

**Rationale.** These packages are several gigabytes together, add no value to a service that only reports health, and would slow every install and CI run. The extra pins the intended stack so the choice is recorded.
