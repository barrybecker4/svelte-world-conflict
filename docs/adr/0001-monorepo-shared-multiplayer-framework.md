---
status: accepted
---

# Monorepo with a shared multiplayer-framework package

We organize this repository as a npm workspaces monorepo: each game is a SvelteKit package under `packages/`, and reusable real-time multiplayer infrastructure lives in `packages/multiplayer-framework`. Games depend on the framework for WebSockets, storage adapters, and the shared worker; game-specific lobby UI, rules, and state shapes stay in each game package. We rejected duplicating WebSocket/DO code per game because maintaining several divergent stacks would block extracting generic patterns and would multiply deployment and bug-fix cost.

See [ARCHITECTURE.md](../../ARCHITECTURE.md) for the package layout and framework scope.
