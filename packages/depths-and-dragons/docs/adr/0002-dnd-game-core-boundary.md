---
status: accepted
---

# Pure rules in @dnd/game-core without app or framework imports

DnD rules, types, and scenario data live in `packages/dnd-game-core` (`@dnd/game-core`). The SvelteKit app and session worker import game-core; game-core must not import `$lib`, `$app`, `$env`, Svelte, `multiplayer-framework`, or `shared-ui`. ESLint enforces this at the repo root. We extract pure logic so unit tests stay fast and portable and so LLM/session concerns do not entangle dice, map, and validation code. Dependency direction is one-way: app and worker → game-core only.

Phased extraction: [MODULARIZATION-PLAN.md](../MODULARIZATION-PLAN.md).
