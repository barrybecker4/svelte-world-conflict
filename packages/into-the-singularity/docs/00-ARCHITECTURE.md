# Into the Singularity — Architecture (code map)

**Audience:** developers and coding agents refactoring or extending the game.

**Relationship to other docs:** [01-OVERVIEW.md](01-OVERVIEW.md) through [05-VICTORY-UI-ARCH.md](05-VICTORY-UI-ARCH.md) describe _design_ (rules, economy, UI intent).
[06-SYSTEM-MODEL.md](06-SYSTEM-MODEL.md) describes the _simulation as a system_ (stocks/flows, per-day ordering, randomness inventory, invariants).
This document describes _where behavior lives in the repo_ and how requests flow at runtime.

---

## Runtime overview

```mermaid
flowchart TB
    subgraph browser [Browser]
        lobby["routes/(home)/+page.svelte"]
        play["routes/(play)/game/[gameId]/+page.svelte"]
        gameView["lib/components/GameView.svelte"]
        wsClient["lib/client/websocket/GameWebSocketClient.ts"]
        conn["lib/composables/useGameConnection.ts"]
        stores["lib/stores/gameState"]
    end

    subgraph pages [SvelteKit Pages and API]
        apiNew["POST /api/game/new"]
        apiJoin["POST /api/game/[id]/join"]
        apiStart["POST /api/game/[id]/start"]
        apiState["GET/PUT /api/game/[id]/state"]
        apiTick["POST /api/game/[id]/tick"]
        apiAction["POST /api/game/[id]/action"]
        apiProposal["POST /api/game/[id]/proposal"]
        apiOther["leave, recap, macro-history, player-event, list, GET game meta"]
        loopSvc["lib/server/game/loop/GameLoopService.ts"]
        tickPipe["lib/server/game/loop/tickPipeline.ts advanceSimulationTick"]
        storage["lib/server/storage/GameStorage.ts"]
        remoteStore["WebSocketWorkerGameRecordStore DO HTTP"]
    end

    subgraph workers [Cloudflare Workers]
        mpWorker["multiplayer-framework worker WebSocket plus state store"]
        roomWorker["packages/into-the-singularity/worker GameRoom DO optional"]
    end

    lobby --> apiNew
    lobby --> apiJoin
    play --> gameView
    gameView --> conn
    conn --> wsClient
    wsClient --> mpWorker
    conn --> apiTick
    apiTick --> loopSvc
    loopSvc --> tickPipe
    loopSvc --> storage
    storage --> remoteStore
    remoteStore --> mpWorker
    gameView --> apiAction
    gameView --> apiProposal
    gameView --> apiState
    play --> stores
```

**Simulation choke point:** All calendar advancement and per-day orchestration funnel through `GameLoop` methods called from `advanceSimulationTick` in [tickPipeline.ts](../src/lib/server/game/loop/tickPipeline.ts). Pages-driven play uses [GameLoopService.ts](../src/lib/server/game/loop/GameLoopService.ts) (`processGameTick`). The optional [GameRoom.ts](../src/lib/server/game/room/GameRoom.ts) Durable Object uses the same `advanceSimulationTick` inside its interval and manual `/tick` handlers.

**Per-day ordering, stocks/flows, randomness:** see [06-SYSTEM-MODEL.md](06-SYSTEM-MODEL.md). Ordered steps for a non-paused calendar day: [gameLoopDayPhases.ts `executeGameSimulationDay`](../src/lib/server/game/loop/gameLoopDayPhases.ts).

**Dual realtime path:** The client keeps a WebSocket to the shared multiplayer worker for push notifications (game updates, lobby) while also **POST**ing `/api/game/[gameId]/tick` on a poll interval so the SvelteKit server advances simulation and persists. See [useGameConnection.ts](../src/lib/composables/useGameConnection.ts).

---

## HTTP API surface (`src/routes/api/`)

Paths are relative to the app origin. Typical verbs:

- **`/api/game/new`** — create lobby game record.
- **`/api/game/list`** — list / discover games (lobby).
- **`/api/game/process-all`** — POST; runs `processAllTicks` for every active game (server-side batch tick).
- **`/api/game/[gameId]`** (GET) — lightweight game metadata (status, players, winner fields); not full state.
- **`/api/game/[gameId]/join`** — player joins with `PlayerSetup`.
- **`/api/game/[gameId]/start`** — host starts; initializes authoritative state.
- **`/api/game/[gameId]/state`** — load or save full `GameRecord` / serialized state (versioned).
- **`/api/game/[gameId]/tick`** — advance simulation one step; primary driver during active play when using Pages loop.
- **`/api/game/[gameId]/action`** — player actions (budget, trades, etc.; see handler and server routes).
- **`/api/game/[gameId]/proposal`** — negotiation / binding proposals.
- **`/api/game/[gameId]/leave`** — disconnect player from game.
- **`/api/game/[gameId]/player-event`** — client-reported events / telemetry hooks.
- **`/api/game/[gameId]/macro-history`** — macro history payloads for charts.
- **`/api/game/[gameId]/recap`** — end-game recap data.
- **`/api/feedback`** — uses multiplayer-framework feedback helper.
- **`/api/admin/stats`** — operator statistics.

Shared route wiring patterns live under [lib/server/routes/](../src/lib/server/routes/) (e.g. `gameRouteShell`, `tickProcessResult`, handlers for join/new/proposal).

---

## Persistence and consistency

[GameStorage.ts](../src/lib/server/storage/GameStorage.ts) implements the hybrid model described in its file header:

- **PENDING** lobby games: KV (`KVStorageAdapter` on `INTO_THE_SINGULARITY_KV`) is acceptable for eventual consistency.
- **ACTIVE** and **COMPLETED** gameplay: strongly consistent reads/writes go through [WebSocketWorkerGameRecordStore.ts](../src/lib/server/storage/WebSocketWorkerGameRecordStore.ts), which calls the **multiplayer-framework** worker HTTP API (`GET`/`PUT` `/state?gameId=...`) backed by a Durable Object game-state store. Version fields and conflict handling matter for concurrent writers (e.g. policy votes from another instance).

Key prefixes and save paths are centralized in [gameStorageKeys.ts](../src/lib/server/storage/gameStorageKeys.ts) and [gameStorageSavePaths.ts](../src/lib/server/storage/gameStorageSavePaths.ts).

Serialization of rich types (Maps, dates) for wire/storage: [gameStateSerializer.ts](../src/lib/game/state/gameStateSerializer.ts), [gameStateDeserializer.ts](../src/lib/game/state/gameStateDeserializer.ts).

---

## Multiplayer framework boundary

- **Client config:** [websocket-config.ts](../src/lib/websocket-config.ts) — production worker URL vs local `localhost:8787` (resolved via `getWorkerHttpUrl` / dev detection from `multiplayer-framework/shared`).
- **Package:** `packages/multiplayer-framework` — WebSocket protocol, shared types (`LobbyUpdateMessage`, `WebSocketClient`, storage adapters, logging). This game does not duplicate that spec here.

**Two workers:** (1) The **shared** multiplayer websocket worker (notify + shared game-state DO API). (2) **`packages/into-the-singularity/worker`** exports [GameRoom](../worker/index.ts) as a **separate** Durable Object worker for optional dedicated room hosting; it reuses the same `GameRoom` class under [lib/server/game/room/GameRoom.ts](../src/lib/server/game/room/GameRoom.ts). Do not conflate the two entrypoints when debugging deployment.

---

## Directory map

- **`src/lib/game/`** — Domain logic and data: `types/`, `constants/`, company formulas, market, macro, tech tree, policy queues, events, proposals, AI heuristics. Prefer **no** Cloudflare or `$app` imports here so unit tests stay fast and portable.

- **`src/lib/server/game/`** — Authoritative simulation glue: [GameLoop.ts](../src/lib/server/game/loop/GameLoop.ts), [CompanyUpdater.ts](../src/lib/server/game/loop/CompanyUpdater.ts), **`weekly/`** ([WeeklyUpdateProcessor.ts](../src/lib/server/game/weekly/WeeklyUpdateProcessor.ts) plus modular `weekly*.ts`; see [06-SYSTEM-MODEL.md](06-SYSTEM-MODEL.md)), [EventGenerator.ts](../src/lib/server/game/loop/EventGenerator.ts), lifecycle ([gameStartHelpers.ts](../src/lib/server/game/lifecycle/gameStartHelpers.ts), [gameEndChecks.ts](../src/lib/server/game/lifecycle/gameEndChecks.ts)), and the **GameRoom** Durable Object class.

- **`src/lib/server/storage/`** — `GameStorage`, KV/DO bridges, open-games cache, stats, version conflict types.

- **`src/lib/server/websocket/`** — Notify helpers targeting the multiplayer worker ([WebSocketNotifications.ts](../src/lib/server/websocket/WebSocketNotifications.ts)).

- **`src/lib/client/`** — Browser-only: WebSocket client, [applyGameStateUpdate.ts](../src/lib/client/applyGameStateUpdate.ts), [gameViewInit.ts](../src/lib/client/gameViewInit.ts) (player id and spectate mode), audio, periodic checks.

- **`src/lib/components/`** — Svelte UI: pages (Dashboard, Allocate, Markets, World, Company, …), modals, lobby, game end.

- **`src/lib/composables/`** — Connection polling, time rate, game end, macro history sync; shared reactive helpers used by components.

- **`src/lib/stores/`** — Client-side game state stores consumed by the UI.

- **`src/routes/`** — SvelteKit file-based routing: `(home)` lobby, `(play)/game/[gameId]` in-game shell.

- **`static/events/`** — Static narrative / event assets (see README files there).

- **`worker/`** — Wrangler entry for the optional GameRoom DO worker.

---

## How to change common things

- **New black swan or narrative event** — Event definitions and processors under `src/lib/game/events/` and server [EventGenerator.ts](../src/lib/server/game/loop/EventGenerator.ts); static copy under [static/events/](../static/events/).

- **New policy question** — Data files under [src/lib/game/policy/questions/data/](../src/lib/game/policy/questions/data/); scoring and queue in `src/lib/game/policy/`.

- **New player-facing API** — Add `src/routes/api/.../+server.ts`, delegate to `src/lib/server/routes/`, use `GameStorage.create(platform)` and existing validation patterns in [api-utils.ts](../src/lib/server/api-utils.ts).

- **New UI screen** — Add or extend a page under `src/lib/components/pages/`, wire navigation from [GameView.svelte](../src/lib/components/GameView.svelte) or layout.

- **Revenue, costs, valuation, markets** — Formulas under `src/lib/game/company/`, `src/lib/game/market/`; daily application in [CompanyUpdater.ts](../src/lib/server/game/loop/CompanyUpdater.ts) and [MarketUpdater.ts](../src/lib/game/market/MarketUpdater.ts) (and related paths).

- **Time rate or pause rules** — [TimeControl.ts](../src/lib/game/time/TimeControl.ts), [TimeControlProcessor.ts](../src/lib/server/game/loop/TimeControlProcessor.ts), and pause conditions in [tickPipeline.ts](../src/lib/server/game/loop/tickPipeline.ts) (policy votes, human-involved proposals).

---

## Guidance for AI-assisted edits

1. Read this file first, then the numbered design doc for the subsystem (e.g. economy → [02-ECONOMIC-MODEL.md](02-ECONOMIC-MODEL.md)).
2. For any change that advances the calendar or mutates macro/companies, trace through **`advanceSimulationTick` → `GameLoop`** before adding side channels.
3. For multiplayer or save bugs, trace **`GameStorage` → `WebSocketWorkerGameRecordStore`** and version / `lastUpdateAt` merge logic ([gameLoopMerge.ts](../src/lib/server/game/loop/gameLoopMerge.ts)).
4. Prefer colocated tests in `__tests__` next to the module; use existing factories under `src/lib/game/company/testUtils/` where applicable.

---

## Type reference (quick link)

Core models remain documented in [05-VICTORY-UI-ARCH.md](05-VICTORY-UI-ARCH.md) §15 (`src/lib/game/types/`). Use that section for `GameState`, `GameRecord`, `Company`, `Proposal`, and related interfaces.
