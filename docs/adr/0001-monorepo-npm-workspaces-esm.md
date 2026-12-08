# ADR 0001: npm-workspaces monorepo, ESM-only TypeScript

**Status:** accepted

**Context.** The `frontend`, `backend`, and `shared` contracts are all TypeScript and change together. The `ml_service` is separate.

**Decision.** One repository with npm workspaces (`frontend`, `backend`, `shared`). All TypeScript packages are ESM (`"type": "module"`, `NodeNext` resolution for Node packages, `Bundler` for the web app). `@maintiq/contracts` is compiled to `dist` and consumed as a normal package by both the API and the web app. The Python service is outside the npm workspace and managed with `pyproject.toml`.

**Consequences.** Contracts must be built before dependents (the root scripts do this). ESM requires explicit `.js` extensions in Node-side relative imports. A single toolchain version covers every TypeScript package.
