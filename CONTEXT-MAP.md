# Context Map

This monorepo has one **shared multiplayer platform** context and separate **game** contexts (one per installable game package). Platform terms live in the framework glossary; rules, lobby copy, and game-specific nouns belong in each game's own `CONTEXT.md` when that package gets a glossary.

## Contexts

- [Multiplayer platform](./packages/multiplayer-framework/CONTEXT.md) — real-time sync, persisted game state, WebSocket worker, storage seams used by every game package
- *Game contexts (add lazily)* — e.g. `packages/world-conflict/CONTEXT.md`, `packages/depths-and-dragons/CONTEXT.md` for terms that only apply inside one game

## Relationships

- **Game package → Multiplayer platform**: Each game package (SvelteKit app under `packages/`) depends on `multiplayer-framework` for WebSockets, notify, and authoritative state storage; it owns rules, UI, and the shape of **Game state**.
- **Game → gameId**: Every **Game** is addressed by a stable `gameId` across Pages API routes, KV metadata, the shared game-state store, and **WebSocket session** routing (production).
- **Player / Host → Game**: **Players** join a **Game**; the **Host** is the signed-in account that created it (where the game requires hosting entitlement).

## Architecture decisions (naming anchors)

These ADRs record *why* the platform is shaped this way; they are not duplicated in `CONTEXT.md`:

| ADR | Slug | Topic |
| --- | --- | --- |
| 0001 | [monorepo-shared-multiplayer-framework](docs/adr/0001-monorepo-shared-multiplayer-framework.md) | Monorepo, framework vs game packages |
| 0002 | [cloudflare-workers-durable-objects-kv](docs/adr/0002-cloudflare-workers-durable-objects-kv.md) | Workers, Durable Objects, KV |
| 0003 | [shared-game-state-durable-object](docs/adr/0003-shared-game-state-durable-object.md) | Shared game-state store keyed by `gameId` |
| 0004 | [local-dev-single-websocket-do](docs/adr/0004-local-dev-single-websocket-do.md) | Single WebSocket DO in local dev |
