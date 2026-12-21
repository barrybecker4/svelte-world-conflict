# Multiplayer platform

Shared real-time infrastructure for every game in the monorepo: WebSocket connections, push **Notifications**, and authoritative **Game state** persistence. Game packages supply rules and UI; this context supplies transport and storage seams.

Decisions: [docs/adr/](../../docs/adr/) (0001–0004). Map: [CONTEXT-MAP.md](../../CONTEXT-MAP.md).

## Language

**Game**:
A playable multiplayer session identified by `gameId` that players join from a link or lobby; one authoritative **Game state** and zero or more **WebSocket sessions** per client.
_Avoid_: match, room, session (when you mean the whole game)

**gameId**:
Internal stable string identifier for a **Game**; used in storage keys, WebSocket routes, and notify calls. Players see a **Room code** instead.
_Avoid_: game code, room id

**Room code**:
Four-character public invitation to a PENDING **Game**, unique within a **Game package**. Alphabet excludes I/O/0/1. The **Shared game-state store** reserves it for up to 24 hours. Share and QR use `/join/ABCD`. Reserve before saving a new game or rematch, release on failed creation, and check that the resolved game is still PENDING before joining. A room code does not prove membership.

**Join mode**:
Lobby and waiting-room join UX is either **single** (interchangeable seats, **Join game**) or **slots** (**Choose seat** when the seat or role matters). A remembered name only prefills; a seat is never claimed on arrival. In **slots** mode the visitor joins by clicking an open seat; in **single** mode they click **Join game**. Filling the last open seat starts the game immediately when the package auto-starts on a full roster.

**Player**:
A participant in a **Game**, usually bound to a slot or name in that game's lobby model; may be human or AI depending on the **Game package**.
_Avoid_: user (unless discussing auth account), client

**Host**:
The signed-in **Platform Account** that creates or owns a **Game** when the **Game package** requires hosting entitlement; **Guests** may join without an account. See [Account platform CONTEXT](../account-platform/CONTEXT.md).
_Avoid_: admin, owner (unless the game UI uses those words consistently)

**Game state**:
The authoritative snapshot of in-progress play for a **Game** (rules, board, turn data, etc.); shape is defined by the **Game package**, stored via the shared game-state store, and broadcast after updates.
_Avoid_: save file, blob, JSON (as a synonym in conversation)

**Shared game-state store**:
Platform persistence for **Game state** and **PENDING** lobby records keyed by `gameId` (one logical store for all games, not one store instance per game). Authoritative for lobby roster and activation across regions; KV is write-through backup. Completed or deleted games must remove their key so storage is reclaimed. ADR: [0015-pending-lobby-on-shared-game-state-do](../../docs/adr/0015-pending-lobby-on-shared-game-state-do.md).
_Avoid_: per-game database, game-state DO (implementation name); KV-only PENDING lobbies

**Notification**:
A server-initiated push over the WebSocket worker (HTTP `/notify`) so connected clients refresh or apply a typed message (often a **Game state** update) without polling.
_Avoid_: webhook, event (generic)

**WebSocket session**:
One browser (or client) connection subscribed to a **Game** via the WebSocket worker; carries subscribe/ping traffic and receives **Notifications** and state messages for that `gameId`.
_Avoid_: socket, connection (when distinguishing from the **Game** itself)

**WebSocket worker**:
The deployed Cloudflare Worker (Durable Objects) that terminates **WebSocket sessions** and handles notify routing; shared across all **Game packages**.
_Avoid_: wrangler, DO (in domain discussion)

**Game package**:
An installable game in the monorepo (`packages/world-conflict`, `packages/fermi-showdown`, etc.): SvelteKit app plus game rules, lobby UI, and **Game state** types; depends on **Multiplayer framework**, not the reverse.
_Avoid_: app, service, microservice

**Multiplayer framework**:
The `multiplayer-framework` workspace package: client WebSocket helper, server storage adapters, shared types, and the **WebSocket worker** implementation.
_Avoid_: multiplayer lib, WS package

**Storage adapter**:
The framework seam through which a **Game package** reads and writes durable records (e.g. lobby metadata in KV) using a consistent interface; distinct from the **Shared game-state store** used for hot **Game state**.
_Avoid_: database layer, repository (unless the game team standardizes on those words)

**Lobby update**:
A typed `lobbyUpdate` WebSocket message on channel `lobby-{gameIdentifier}` (via `getLobbyChannelId`) that pushes a minimal **Game** summary (`LobbyGameSummary`) so open-game lists merge roster changes without waiting for KV list refetch. Server routes call `createLobbyNotifier` (`lobbyGameCreated` / `lobbyGameUpdated` / `lobbyGameRemoved`); clients merge via `reduceLobbyGames` in `shared/lobbyState.ts`.
_Avoid_: polling-only lobby, bare `gameUpdated` without summary for slot UI; `getLobbyGameId` (renamed — not a game-record load)

**Lobby lifecycle (server)**:

- Create while accepting players → `lobbyGameCreated(summary)`
- Join or leave while still in lobby → `lobbyGameUpdated(summary)` **and** `gameUpdate` to `{gameId}` (see ADR 0011)
- Start, auto-start, or game leaves lobby → `lobbyGameRemoved(gameId)` **and** `gameStarted` + `gameUpdate` to `{gameId}`

**Waiting room notify**:
On roster changes while `PENDING` (join, leave, disconnect), and on host/auto start, always push through one Seam: `notifyLobbyRosterChange` / route option `notifyRosterChange(game, started)` — dual-channel to `{gameId}` and `lobby-{gameIdentifier}`. Implemented by `notifyLobbyRosterChange()` in `shared/notify/lobbyRosterNotify.ts`; composed for named-seat party games by `createRedactedGameWebSocketNotifier` and for action-sync arena games by `createActionSyncGameWebSocketNotifier`. Route factories (`namedSeatJoin`, `pendingDisconnectPlayerEvent`, `hostStart`, `leavePendingGame`, `joinPendingGame`, `arenaHostStart`) accept that Seam — do not inline `gameStarted` + `gameUpdate` + lobby calls. Optional arena `playerLeft` / `playerJoined` is additive wire, not a substitute for the dual-channel Seam. ADR: [0011-waiting-room-notify-contract](../../docs/adr/0011-waiting-room-notify-contract.md).

**Action Sync Game WebSocket Notifier**:
Factory `createActionSyncGameWebSocketNotifier` in `shared/notify/` for Tick Room / action-sync arena **Game packages**. Owns `gameSnapshot` / `gameAction` / `gameUpdate` / `gameStarted`, additive `playerJoined` / `playerLeft`, lobby create/update/remove, and **Waiting room notify**. When `gameState` is missing, still dual-channel to `{gameId}` with a minimal payload (PENDING or ACTIVE) plus the lobby message — never lobby-only for PENDING roster changes or start. Log-and-rethrow on all public methods. **Game packages** inject `gameIdentifier`, `websocketConfig`, and `toLobbySummary`; keep a thin `WebSocketNotifications` export. Arena disconnect seats use `createArenaPendingDisconnectPlayerEventHandler`.
_Avoid_: copying Tank/Snake/Warfront/Space War `WebSocketNotifier` twins; stretching `createRedactedGameWebSocketNotifier` with arena flags; inlining dual-channel roster notify in routes; skipping in-room `gameUpdate`/`gameStarted` when wire state is absent

**Waiting Room Shell**:
Shared **PENDING** overlay UI in `shared-ui` (`WaitingRoomShell`) for arena-style named-seat lobbies: hydrate seat from client storage, refresh/join/start/leave via a game Adapter, slot grid (**slots** join on seat click; **single** via **Join game**), Host start (including start-with-open-slots), and `useWaitingRoomSync` wiring. **Game packages** supply constants, copy, `settingsLine`, colors, and thin `GameApiClient` / storage Adapters (Tank Battle and Space War today). Not open-games home lobby UI; not party `*WaitingView`; not strategy WaitingRooms with embedded settings editors.
_Avoid_: duplicating Tank/Space WaitingRoom shells; conflating with lobby **Host** vs **Tick Room Host**

**Action**:
A typed, deterministic command (e.g. `tickFrame`, `attack_region`) that the authoritative server validates and applies via a game-specific reducer; broadcast to clients as `gameAction` with monotonic **seq** so clients replay the same transitions without full state diffs.
_Avoid_: event (generic), patch, move (when you mean the wire command)

**seq**:
Monotonic per-game action sequence number. Snapshots (`gameSnapshot`) carry the seq they reflect; incremental updates use `gameAction.seq`. Clients ignore duplicates and request a snapshot on gap. Utilities live in `shared/sync/seq.ts`.
_Avoid_: tick (tank-battle sim step — related but not identical), lastUpdateAt alone (version timestamp complements seq)

**Action sync client**:
Generic client-side shell (`createActionSyncClient` / `ActionSyncClient` in `shared/sync/actionSyncClient.ts`) that applies `gameSnapshot` / `gameAction` using **seq** helpers; **Game packages** supply `reduce` (and optional clone / presentation hooks) via thin typed wrappers.
_Avoid_: SyncClient (unless naming a game-specific wrapper), reducer (when you mean the whole shell)

**Tick Room Host**:
Alarm-driven Durable Object runtime for ACTIVE realtime **Games** that apply `tickFrame` **Actions** at a fixed tick rate, accept room **WebSocket sessions** (`submitAction`), and broadcast `gameAction` / `gameSnapshot` with **seq** (room WS always; shared-worker **Notification** skipped for `tickFrame`). Import from `multiplayer-framework/worker/tickRoomHost` (`defineTickRoomDurableObject` / `createTickRoomHost`); do not re-export from the Cloudflare worker entry (`worker/index.ts`) — non-handler exports break wrangler. **Game packages** supply a thin adapter: `reduce`, quiescence, `parseClientAction`, `validateResign`, KV binding/prefix, optional `migrateRecord` / `onGameCompleted` / `idleTimeout`. Optional **`tickDrive: 'client'`** mode is an **action relay**: no 20 Hz `tickFrame` fanout; host stamps wall-clock `atTick`, keeps an action log, and verifies `reportFinished` / checksums by **replaying** that log (relay for ticks, authoritative for completion). Optional **idle timeout** tracks human presence (room WS pings) and gameplay `submitAction` age; when all tracked humans go AFK it applies an `idleTimeout` **Action** so the room force-finishes and DO alarms stop (limits Durable Object request billing for abandoned matches). Not the lobby **Host** player; not Singularity’s interval **GameRoom** (HTTP-proxied mutations).
_Avoid_: copying Tank Battle / Space War room DO shells; putting physics or reduce into the framework; stretching this Module to cover turn-based Pages-authoritative games; treating client-drive finish as client-trusted without action-log replay

**Tick Room WebSocket client**:
Client shell (`createTickRoomWebSocketClient` in `multiplayer-framework/client`) that connects to a **Tick Room Host** worker, ping/RTT, and sends `submitAction` for control **Actions**. **Game packages** pass config + action types via a thin wrapper.
_Avoid_: per-game reimplementation of subscribe/reconnect/ping for arena room sockets

**Tick Room Match Session**:
Client module that wires a **Tick Room WebSocket client** to an **Action sync client** for an ACTIVE arena **Game**: connect + ping, apply `gameSnapshot` / `gameAction`, and single-flight room `requestSnapshot` on **seq** gap (ADR 0013). Treats `phase === 'finished'` as terminal (no gap recovery). When `tickDrive: client`, runs a local tick loop, buffers `atTick` actions until `simTick` catches up, **requests host snapshot** if an action arrives with `atTick < simTick` (no silent late-apply), and **bursts catch-up** toward host wall clock using snapshot `matchStartAt` / `tickMs` when the client is behind. **Game packages** inject room + sync adapters, `offlineMessage` / `gapLostMessage`, and own presentation (vision, FX, overlays) outside this module.
_Avoid_: MatchSession (Warfront-local name for the thin shell that wraps this), inlining gap recovery in Svelte, HTTP GET for play-time resync, putting fog/FX/reduce into the framework; late-applying past-tick actions into current state

**Tick Room Play Mode**:
`local` | `room` (`resolveTickRoomPlayMode` in `shared/tickRoom/playMode.ts`). ≤1 human (AI seats allowed) → `local` (browser-authoritative, no room DO); otherwise `room`. Set on ACTIVE create/start; **Tick Room Pages Storage** skips room via `isLocalActive`.
_Avoid_: duplicating ≤1-human resolution per arena package

**Local Tick Session**:
Browser play loop (`createLocalTickSession` in `multiplayer-framework/client`) for `playMode: local`: `setInterval` `tickFrame` through an **Action sync client**, player `submit`, `onFinished` when phase is finished. Finish persists via `completeLocalTickRoomGame` (server) — trusts client finished state. **Game packages** inject sync port, tick ms, and thin `/complete` routes.
_Avoid_: room WebSocket for solo; copying per-game interval shells; server finish verification for local mode

**Tick Room Pages Client**:
Pages-side HTTP client for a **Tick Room Host** worker (`start` / `tryStart` / `loadGame` / `stop` / `resign`): service binding in production, local URL in dev. Used by resign routes and by **Tick Room Pages Storage**. **Game packages** inject internal origin, service-binding env key, local base URL, and error label.
_Avoid_: copying Tank/Snake/Warfront/Space War `*RoomClient` twins; putting room physics or reduce into the client

**Tick Room Pages Storage**:
Pages hybrid persistence for arena **Games**: PENDING → **Shared game-state store** + KV backup; ACTIVE → Shared store + KV + room `tryStart` (skipped when `isLocalActive`); COMPLETED → KV + room stop + clear Shared store. `loadGame` merges KV / Shared store / room and never trusts a lone stale KV `PENDING` when room or Shared store has `ACTIVE`. Also `loadPendingGame` (Shared-first), `ensureRoomStarted`, `isRoomSimulating`, `saveActiveGameToKv`. Optional `onAfterSave(game, previousStatus)` for stats/completed logging. **Game packages** keep seat ops, open/active lists, stale scan, and `deleteGame` in a thin `GameStorage` shell. ADR: [0015](../../docs/adr/0015-pending-lobby-on-shared-game-state-do.md).
_Avoid_: full GameStorage in the framework; inlining hybrid policy per arena package; stretch to Singularity GameRoom (ADR 0010); KV-only PENDING short-circuit on load

**Named-seat game API helpers**:
Shared HTTP helpers for lobby/CRUD routes used by named-seat **Game packages** (`handleApiResponse`, `fetchNamedSeatGameState`, `postNamedSeatCreate`, `postNamedSeatJoin`, `postNamedSeatStart`, etc. in `shared/client/namedSeatGameApi.ts`). Per-game mutations stay in each package's `GameApiClient`.
_Avoid_: GameApiClient (that is the game-facing class), REST client (generic)

**Named-seat lobby storage**:
Layered adapter contract for named-seat lobby HTTP shells (`server/routes/namedSeatLobbyStorage.ts`): `loadGame` (default authoritative read), `saveGame` (optional expected version), and for join / **Named Seat Party Route Kit** also `loadLobbyGame` (PENDING merge by `lastUpdateAt` with DO preferred on tie; newer DO ACTIVE wins so start is not hidden behind stale KV). Host start, pending disconnect, and game-state GET take the narrower load/save (or load-only) surface — not a forced stub `loadLobbyGame`. Arena leave stays a separate seam (`removePlayerFromGame` + `loadGame`).
_Avoid_: `getLobbyGame` / `getGame` as factory verbs; “Lobby game store”; collapsing `loadLobbyGame` into `loadGame` when the hybrid lobby policy is required

**Named-seat hybrid game loader**:
Shared KV + **Shared game-state store** read policy for party **Game packages** (`createNamedSeatHybridGameLoader` in `shared/storage/`): `fetchGame` merge (KV `COMPLETED` wins over stale DO `ACTIVE`; else DO `ACTIVE`/`COMPLETED`; else PENDING by newer `lastUpdateAt`, DO on tie) and `loadLobbyGame` (same PENDING merge + newer DO ACTIVE). PENDING saves use `persistPendingLobbyRecord` (DO then KV). **Game packages** inject `loadKv` / `loadRemote` / `isGameRecord`; keep phase sync, save, and open-games lists in `GameStorage`.
_Avoid_: re-copying merge loops per party game; preferring stale DO ACTIVE over KV COMPLETED; deleting DO before PENDING save; stretching to Tick Room Pages Storage (room HTTP, different authority)

**Named-seat route factories**:
Server request-handler factories in `server/routes/` for common lobby shells: open games, admin stats, feedback, game-state GET, named-seat join, host start (`createHostStartHandler`), pending disconnect player-event (`createPendingDisconnectPlayerEventHandler`), and arena leave (`createLeavePendingGameHandler`). **Game packages** supply **Named-seat lobby storage** (or the narrower load/save layer), redact/activate/canStart, and **Waiting room notify** via `notifyRosterChange` (same Seam as `notifyLobbyRosterChange`).
_Avoid_: copying start/player-event/leave HTTP shells across party games; putting game-action endpoints in the framework; passing fragmented `gameStarted`/`lobbyGameUpdated` notify bags into those factories; fragmented `getLobbyGame`/`getGame`/`loadGame` load names across factories

**Tick Room pending join**:
HTTP factory `createJoinPendingGameHandler` for configured-slot arena lobbies (Tank Battle / Space War / Warfront): claim first Open slot with retry, optional additive `playerJoined`, auto-start when full, **hard-fail with seat rollback** if seat claim succeeded but start fails, and **Waiting room notify** via `notifyRosterChange`. **Game packages** supply storage (including `removePlayerFromGame`), `createPlayer`, activate-only `startGame` (no inline notify), and notify adapters — not twin fat `join/+server.ts` files.
_Avoid_: copying tank/space join route bodies; notifying inside `startGame` when the join/start route owns the Seam; soft-success when auto-start fails after join; leaving a claimed seat after a failed auto-start

**Tick Room host start**:
HTTP factory `createArenaHostStartHandler` for the same arena lobbies: require `playerSlotIndex`, Host = lowest non-AI seat (`getHostSlotIndex`), activate-only `startGame`, then **Waiting room notify** via `notifyRosterChange(started=true)`. Distinct from party `createHostStartHandler` (named-seat `hostSlotIndex` + in-memory activate).
_Avoid_: unauthenticated arena start; stretching party hostStart onto Tick Room activate; notifying inside `startGame`

**Game record OCC mutate** (Optimistic Concurrency Control):
Shared helper `mutateGameRecordWithRetry` in `shared/storage/mutateGameRecord.ts`. **OCC** here means: load a game, mutate in memory, then save only if `lastUpdateAt` still matches the value seen at load (`saveGame(expectedLastUpdateAt)`); on **VersionConflictError**, reload and retry instead of locking the record. Flow: load → optional prepare → apply → versioned save. Apply returns success, domain rejection (no retry), or hard abort (status + error). **Game packages** supply only `apply` (and optional `prepare`); do not re-copy OCC loops in action routes.
_Avoid_: per-route load/save/409 loops; saving ACTIVE mutations without expected version; treating domain rejection as version conflict

**Named Seat Party Route Kit**:
`createNamedSeatPartyRouteKit` (+ `createNamedSeatLobbyReadyApplyJoin` / color-seat helpers) bundles join and optional pending-disconnect `player-event` for colored named-seat party Games (including Tic-Tac-Toe, Quantum Tic-Tac-Toe, Capablanca Shogi with `includePlayerEvent: false` and auto-ACTIVE when seats fill). Storage is **Named-seat lobby storage** (`loadLobbyGame` + `loadGame` + versioned `saveGame` with `lastUpdateAt`). **Game packages** keep one thin adapter module that supplies storage, colors, `applyJoin` (or lobby-ready helper), redact, notify, and optional `onSuccess` / rejoin / verifyMode — not twin copy-paste `+server.ts` files. Join response is `{ success, player, game }` — infer start from `game.status === 'ACTIVE'`, not a `gameStarted` boolean.
_Avoid_: empty per-game `WebSocketWorkerGameRecordStore` subclasses (use `createWorkerGameRecordStore`); re-inlining identical player-event adapters; Party Route Kit storage as a union of differently named load methods; hand-rolled join when storage already has `loadLobbyGame` + versioned save

**Lobby merge factory**:
Shared constructors for common open-games merge options (`createDefaultPendingLobbyMergeOptions`, `createSlotConfigLobbyMergeOptions` in `shared/lobby/lobbyMergeFactories.ts`). Display row mapping stays in the **Game package**.
_Avoid_: OpenGamesManager (shared-ui orchestration), lobby reducer (prefer **Lobby update** + `reduceLobbyGames`)

**KV binding storage**:
Factory `createKvStorageFromBinding(platform, bindingName)` in `server/storage/createKvStorageFromBinding.ts` that returns a **Storage adapter** for a Cloudflare KV binding name (memory fallback in local dev). **Game packages** keep a thin class wrapping their binding name.
_Avoid_: per-game reimplementation of `KVStorageAdapter` construction

**Worker game-record store**:
HTTP client for the **Shared game-state store** (`GET` / `PUT` / `DELETE` `/state?gameId=`) via `WorkerGameRecordStore` / `createWorkerGameRecordStore` in `shared/storage/workerGameRecordStore.ts`. **Game packages** call the factory with `websocketConfig` (and optional `useLocal`); do not mint empty subclasses.
_Avoid_: WebSocketWorkerGameRecordStore as a long-lived domain name (legacy alias / custom DO clients only — e.g. Singularity, Depths), inventing per-game `/state` clients

**Named-seat lobby summary**:
Shared mapper `gameRecordToNamedSeatLobbySummary` in `shared/lobby/namedSeatLobbySummary.ts` from a seated-name **Game** record to `LobbyGameSummary`. Arena/strategy games that add extra summary fields keep local wrappers.
_Avoid_: inventing divergent lobby summary field names for party games

**Open/active games cache helpers**:
Parameterized KV list caches for PENDING open games and ACTIVE game IDs (`createOpenGamesCacheHelpers`, `createActiveGamesCacheHelpers`, `GameCacheCoordinator`, `deleteStaleGames` in `shared/storage/`). **Game packages** supply cache key strings, `createGameInfo`, and `shouldKeepInOpenCache`.
_Avoid_: duplicating cache coordinator logic; OpenGamesManager (client)

**Daily game stats service**:
Shared lifecycle for admin/historical daily aggregates (`createDailyGameStatsService` in `shared/storage/dailyGameStatsService.ts`): key prefix, start/complete/abandon/error recording, and date-range reads. **Game packages** supply empty-stats shape and metric hooks (`onGameStarted`, `onGameCompleted`, …).
_Avoid_: one universal `DailyGameStats` type for all games; putting stats UI types in the framework

**Rematch**:
A sibling **Game** created from a COMPLETED source that copies seats, host, and create-time options. Idempotent via `rematchGameId` on the source. Solo / single-human rematches may auto-start; multi-human rematches stay PENDING until every named human seat **arrives** (`rematchArrivedSlots`) or the host starts early. Arena rematches seat only the initiator; other human seats become **Open** so the sibling appears in the open-games lobby (peers can Join or claim via Rematch). Arena sources may still be ACTIVE with `gameState.phase === 'finished'` when rematch is requested — rematch promotes them to COMPLETED. Party sources (Word Shake) may still be ACTIVE with play phase `RESULTS`; pass `getPlayPhase` so rematch promotes them the same way. Clients watching the completed source stay subscribed so `rematchGameId` can flip Join rematch. Shared helpers and `createRematchRouteKit` in `shared/rematch/` + `server/routes/rematchRouteKit.ts`. ADR: [0017-shared-rematch](../../docs/adr/0017-shared-rematch.md).
_Avoid_: client-only `POST /new` as rematch for multi-human arenas; requiring AI seats to arrive; keeping all humans Set on arena rematch (hides the lobby row)
