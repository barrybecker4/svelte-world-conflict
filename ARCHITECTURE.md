# Multiplayer Games Platform Architecture

Recorded architecture decisions (why, not how-to): [docs/adr/](docs/adr/). Game-specific decisions live in `packages/<game>/docs/adr/` where present.

Domain glossaries (what terms mean, not why we built it): [CONTEXT-MAP.md](CONTEXT-MAP.md) lists the shared multiplayer platform and each game package `CONTEXT.md`. Add or extend a game glossary when you introduce new domain vocabulary.

## 📦 Monorepo Structure

This repository is organized as a monorepo containing multiple multiplayer games sharing common infrastructure:

```
svelte-world-conflict/
├── packages/
│   ├── multiplayer-framework/           # Reusable WebSocket framework
│   │   ├── src/
│   │   │   ├── client/                  # WebSocket client + Tick Room clients
│   │   │   ├── server/                  # Storage adapters + route factories
│   │   │   ├── worker/                  # Durable Objects (WebSocket + Tick Room Host)
│   │   │   └── shared/                  # Types, lobby helpers, rematch, notifications
│   │   └── package.json
│   │
│   ├── shared-ui/                       # Common Svelte components
│   │   ├── src/
│   │   │   ├── components/              # Reusable UI components
│   │   │   │   ├── lobby/               # Open games list UI
│   │   │   │   └── waitingRoom/         # Waiting room shell
│   │   │   ├── composables/             # useWaitingRoomSync, etc.
│   │   │   └── styles/                  # Design tokens + base styles
│   │   └── package.json
│   │
│   ├── game-search/                     # Shared turn-based AI
│   │   └── src/                         # MinimaxHooks, iterative deepening
│   │
│   ├── e2e-shared/                      # Playwright config + test helpers
│   │   └── src/
│   │       ├── config/                  # Shared Playwright config
│   │       └── helpers/                 # Test utilities
│   │
│   ├── world-conflict/                  # Risk-like strategy game
│   ├── galactic-conflict/               # Space-themed strategy
│   ├── fermi-showdown/                  # Fermi estimation party game
│   ├── depths-and-dragons/              # 5e SRD with AI game master
│   ├── mastery-quest/                   # AI teaching game
│   ├── tank-battle/                     # Real-time tank arena
│   ├── warfront/                        # Supreme Commander-style RTS
│   ├── snake/                           # Multiplayer Snake
│   ├── web-hockey/                      # Puck arena
│   ├── splash/                          # MLS-MPM fluid arena
│   └── ...                              # Additional game packages
│
└── package.json                         # Root workspace configuration
```

### Framework Package Scope

The `multiplayer-framework` provides generic multiplayer infrastructure:

- **Client**: WebSocket connection management, reconnection, keep-alive, Tick Room WebSocket client, Tick Room Match Session, Local Tick Session, Action Sync Client
- **Server**: Storage abstraction with Cloudflare KV implementation, route factories for lobby operations (join, host start, leave, disconnect), Tick Room Pages Client + Storage, Named-seat hybrid game loader, game cache helpers, rematch route kit
- **Worker**: Durable Objects for WebSocket session management, SharedGameStateDO (authoritative PENDING lobby + game state store), Tick Room Host (alarm-driven arena game runtime)
- **Shared**: Type definitions, lobby state helpers (reduceLobbyGames, lobby merge factories, named-seat lobby summary), rematch helpers (arrival, link, seat management), notification factories (Action Sync notifier, lobby notifier, waiting room notify contract), Named Seat Party Route Kit, OCC mutate helpers, client storage and API helpers

### Shared-UI Package Scope

The `shared-ui` package provides reusable Svelte 5 components and composables:

- **Components**: Lobby (open games list), WaitingRoomShell (arena-style named-seat lobbies), PlayerSlotCard, EditablePlayerName, GameInfoHeader, UI primitives (buttons, spinners, tooltips, etc.)
- **Composables**: useWaitingRoomSync (dual-channel roster sync), useWebSocketClient
- **Styles**: Design tokens (tokens.css), base styles, Tailwind configuration

### Game-Search Package Scope

The `game-search` package provides turn-based AI search:

- **MinimaxHooks**: Hook-based alpha–beta search with iterative deepening for turn-based games

### E2E-Shared Package Scope

The `e2e-shared` package provides Playwright test infrastructure:

- **Config**: Shared Playwright configuration factory
- **Helpers**: Test utilities for navigation, lobby operations, waiting room sync, cleanup, concurrent joins

### Game-Specific Scope

Each game package contains:
- Game rules and state management
- Game-specific UI components and routes
- Battle/gameplay animations
- AI opponent implementations (where applicable)
- SvelteKit pages and API routes

## 🏗️ Overall System Architecture

The platform is built on a modern serverless architecture using Cloudflare's ecosystem:

```
┌────────────────────────────────────────────────────────────────────────────┐
│                        Game Packages (SvelteKit)                           │
├────────────────────────────────────────────────────────────────────────────┤
│                                                                            │
│  ┌─────────────────────┐     ┌──────────────────┐                          │
│  │   SvelteKit App     │     │   Cloudflare     │                          │
│  │   (Frontend)        │────▶│   Pages/Workers  │                          │
│  │                     │     │                  │                          │
│  │ • Game UI           │     │ • API Routes     │                          │
│  │ • Game Rules        │     │ • Game Logic     │                          │
│  │ • Uses shared-ui    │     │ • Uses Framework │                          │
│  │ • Uses Framework    │     │   Storage/Routes │                          │
│  │   WebSocket Client  │     │ • KV Operations  │                          │
│  └──────────┬──────────┘     └────────┬─────────┘                          │
│             │                         │                                    │
└─────────────┼─────────────────────────┼────────────────────────────────────┘
              │                         │
              │ WebSocket               │ HTTP Notifications + Tick Room API
              │                         │
┌─────────────┼─────────────────────────┼───────────────────────────────────┐
│             │   multiplayer-framework │                                   │
├─────────────┼─────────────────────────┼───────────────────────────────────┤
│             │                         │                                   │
│  ┌──────────▼──────────┐     ┌────────▼────────┐     ┌─────────────────┐ │
│  │  WebSocket Worker   │     │  Shared Game    │     │  Cloudflare KV  │ │
│  │  (Durable Objects)  │◄────┤  State Store    │────▶│                 │ │
│  │                     │     │  (DO)           │     │ • Backup storage│ │
│  │ • Real-time updates │     │                 │     │ • COMPLETED     │ │
│  │ • Session mgmt      │     │ • PENDING lobby │     │ • Open-game     │ │
│  │ • Message routing   │     │ • Game state    │     │   index cache   │ │
│  │ • Broadcasting      │     │ • Authoritative │     └─────────────────┘ │
│  └─────────────────────┘     └─────────────────┘                         │
│                                                                           │
│  ┌─────────────────────┐                                                 │
│  │  Tick Room Host     │     (For arena games: Tank, Snake, Web Hockey,  │
│  │  (Durable Objects)  │      Warfront, Splash, Space War)               │
│  │                     │                                                 │
│  │ • Alarm-driven ticks│                                                 │
│  │ • ACTIVE game sim   │                                                 │
│  │ • Room WebSocket    │                                                 │
│  │ • Action validation │                                                 │
│  │ • Seq broadcast     │                                                 │
│  └─────────────────────┘                                                 │
│                                                                           │
└───────────────────────────────────────────────────────────────────────────┘
```

**Key:**
- **Top section**: Game-specific packages (UI, rules, routes)
- **Bottom section**: Reusable framework (multiplayer-framework)
- **SharedGameStateDO**: Authoritative for PENDING lobby records (ADR 0015)
- **Tick Room Host**: Optional alarm-driven runtime for arena games (ADR 0013)
- **KV**: Write-through backup and completed game storage

## 🔄 Real-time Communication Flow

### Pages-Authoritative Games (Turn-based, Party Games)

```
┌─────────────┐  WebSocket  ┌──────────────────┐  HTTP POST  ┌─────────────────┐
│   Client    │◄────────────│  WebSocket DO    │◄────────────│  Pages Worker   │
│             │  subscribe  │  (shared)        │  /notify    │                 │
│ • Game UI   │             │                  │             │ • API Routes    │
│ • Actions   │             │ • Session mgmt   │             │ • Game Logic    │
│ • Updates   │             │ • Notify relay   │             │ • Mutation      │
└─────────────┘             │ • Broadcasting   │             │ • Storage       │
       │                    └──────────────────┘             └─────────────────┘
       │                                                              │
       │                           ┌──────────────────────────────────┘
       │                           │
       │                           ▼
       │                    ┌──────────────────┐
       │                    │ SharedGameState  │
       └───── HTTP ────────▶│ DO (per gameId) │
         POST /api/move     │                  │
                            │ • PENDING lobby  │
                            │ • Game state     │
                            │ • Authoritative  │
                            └──────────────────┘
```

### Arena Games (Real-time, Tick-driven)

```
┌─────────────┐  Room WS   ┌──────────────────┐  HTTP API   ┌─────────────────┐
│   Client    │◄───────────│  Tick Room Host  │◄────────────│  Pages Worker   │
│             │ subscribe  │  DO (per gameId) │  start/stop │                 │
│ • Game UI   │            │                  │  resign     │ • Lobby Routes  │
│ • Actions   │            │ • Alarm ticks    │             │ • Join/Start    │
│ • Predict   │            │ • submitAction   │             │ • Storage       │
│ • Seq sync  │            │ • Seq broadcast  │             │                 │
└─────────────┘            │ • Authoritative  │             └─────────────────┘
       │                   │ • Quiescence     │                      │
       │                   └──────────────────┘                      │
       │                            │                                │
       │                            ▼                                ▼
       │                    ┌──────────────────┐          ┌──────────────────┐
       └──── WebSocket ────▶│  WebSocket DO    │          │ SharedGameState  │
          /notify subscribe │  (shared)        │          │ DO               │
                            │                  │          │                  │
                            │ • gameStarted    │◄─────────│ • PENDING lobby  │
                            │ • playerJoined   │  notify  │ • Activation     │
                            └──────────────────┘          └──────────────────┘
```

**Flow types:**
- **Dual-channel notify**: Roster changes push to both `{gameId}` and `lobby-{gameIdentifier}` (ADR 0011)
- **Action sync**: Incremental `gameAction` with monotonic `seq` for efficient updates (ADR 0005)
- **Tick Room**: Alarm-driven `tickFrame` actions broadcast via room WebSocket (ADR 0013)

## 🎮 Game State Management Patterns

### Lobby State Management (Framework-Provided)

```
PENDING Lobby Lifecycle
├── Storage Authority (ADR 0015)
│   ├── SharedGameStateDO (authoritative for PENDING)
│   ├── KV (write-through backup)
│   └── Hybrid loader merges both on read
│
├── Roster Operations (Framework helpers)
│   ├── Join: OCC mutate + dual-channel notify
│   ├── Leave: Remove player + notify
│   ├── Disconnect: Player event route + notify
│   └── Host Start: Activate + gameStarted
│
├── Real-time Sync (ADR 0011)
│   ├── Channel: {gameId} (in-room waiting room)
│   ├── Channel: lobby-{gameIdentifier} (open games list)
│   ├── Messages: gameUpdate, lobbyGameUpdated, gameStarted
│   └── Client: useWaitingRoomSync (shared-ui)
│
└── Open Games List
    ├── KV cache with periodic refresh
    ├── WebSocket lobby channel updates
    └── reduceLobbyGames applies incremental changes
```

### Turn-Based Game State (Game-Specific)

Example: World Conflict, Depths & Dragons, Capablanca Shogi

```
Game State Structure (per package)
├── Status: PENDING | ACTIVE | COMPLETED
├── Players: Array of named-seat players
├── Game-specific fields
│   ├── World Conflict: regions, soldiers, turnNumber
│   ├── Depths & Dragons: entities, map, narrative
│   └── Capablanca Shogi: board, captured pieces
│
├── Mutations via Pages API
│   ├── POST /api/game/[id]/move
│   ├── Validate action
│   ├── Apply to state
│   ├── Save to SharedGameStateDO + KV
│   └── Notify via /notify (WebSocket broadcast)
│
└── Client Updates
    ├── Subscribe to {gameId}
    ├── Receive gameUpdate message
    ├── Refetch or apply payload
    └── Re-render UI
```

### Arena Game State (Tick Room Pattern)

Example: Tank Battle, Snake, Web Hockey, Warfront, Splash

```
Tick Room Game State
├── Lifecycle
│   ├── PENDING: Created via lobby (SharedGameStateDO)
│   ├── Activation: tryStart sends state to Tick Room DO
│   ├── ACTIVE: Tick Room authoritative (20Hz or 30Hz ticks)
│   └── COMPLETED: Stop room, persist to KV, clear DO
│
├── Tick Room Host (ADR 0013)
│   ├── Alarm-driven tickFrame actions
│   ├── submitAction from room WebSocket clients
│   ├── Seq-numbered gameAction broadcast
│   ├── Quiescence detection
│   └── Optional idle timeout
│
├── Client Sync (Action Sync)
│   ├── Action Sync Client (framework)
│   ├── Tick Room Match Session (framework)
│   ├── Buffer actions until seq caught up
│   ├── Request snapshot on seq gap
│   └── Game-specific reduce + presentation
│
└── Tick Drive Modes
    ├── Server-drive: Host runs ticks, clients apply
    └── Client-drive: Clients tick, host relays + verifies
```

### Message Flow Patterns

**Pages-Authoritative (Turn-based):**
```
Client Action → HTTP POST → Pages validate/mutate → 
  → Save (SharedGameStateDO + KV) → POST /notify → 
  → WebSocket DO broadcast → gameUpdate → Clients refetch
```

**Tick Room (Arena):**
```
Client Action → Room WS submitAction → Tick Room validate → 
  → Apply in reduce → Broadcast gameAction (seq) → 
  → Clients apply via Action Sync → Render
```

**Waiting Room (Both patterns, ADR 0011):**
```
Join/Leave → Save (SharedGameStateDO + KV) → 
  → Dual-channel notify:
      1. gameUpdate to {gameId}
      2. lobbyGameUpdated to lobby-{gameIdentifier}
  → In-room clients + open-games list both see change
```

## 🔧 Key Framework Features

### Lobby and Waiting Room Infrastructure

The framework now includes comprehensive lobby infrastructure (contradicting the original statement that these were game-specific):

**Server-side (multiplayer-framework):**
- **Route factories** for common lobby operations:
  - `createHostStartHandler` - Host starts a named-seat game
  - `createArenaHostStartHandler` - Host starts an arena game
  - `createJoinPendingGameHandler` - Join arena lobby with auto-start
  - `createLeavePendingGameHandler` - Leave a pending game
  - `createPendingDisconnectPlayerEventHandler` - Handle disconnects
  - `createNamedSeatPartyRouteKit` - Bundled join + player-event for party games
  - `createRematchRouteKit` - Rematch with arrival lobby (ADR 0017)
- **Lobby state helpers**:
  - `reduceLobbyGames` - Merge lobby updates into client cache
  - `createDefaultPendingLobbyMergeOptions` - Standard lobby merge
  - `gameRecordToNamedSeatLobbySummary` - Convert game to summary
  - `createOpenGamesCacheHelpers` - KV cache coordination
- **Notification helpers**:
  - `notifyLobbyRosterChange` - Dual-channel notify (ADR 0011)
  - `createActionSyncGameWebSocketNotifier` - Arena game notifier
  - `createRedactedGameWebSocketNotifier` - Party game notifier
  - `createLobbyNotifier` - lobbyGameCreated/Updated/Removed

**Client-side (shared-ui):**
- **WaitingRoomShell** - Arena-style waiting room overlay with:
  - Seat grid with player names and AI markers
  - Auto-claim open seat on first visit
  - Host start button (including start-with-open-slots)
  - Invite link sharing
  - Real-time roster sync via useWaitingRoomSync
- **Lobby components** - Open games list UI
- **useWaitingRoomSync** - Composable for dual-channel roster updates

### Storage Abstractions

**SharedGameStateDO (ADR 0015):**
- Authoritative storage for PENDING lobby records
- Prevents stale KV reads on cross-region joins
- Fast lobby roster updates (eventual consistency issues resolved)
- Hybrid loaders merge DO + KV on read

**Storage Adapters:**
- `createKvStorageFromBinding` - Factory for KV adapters
- `createWorkerGameRecordStore` - HTTP client for SharedGameStateDO
- `createNamedSeatHybridGameLoader` - Merge DO + KV reads
- `createTickRoomPagesStorage` - PENDING/ACTIVE/COMPLETED lifecycle

**Persistence Helpers:**
- `mutateGameRecordWithRetry` - OCC with version conflict retry
- `persistPendingLobbyRecord` - Write DO then KV
- `createDailyGameStatsService` - Admin stats aggregation

### Tick Room Architecture (ADR 0013)

For real-time arena games, the framework provides complete Tick Room infrastructure:

**Tick Room Host (Worker/DO):**
- `defineTickRoomDurableObject` - Define production DO classes
- `createTickRoomHost` - Testable host with ports
- Alarm-driven tick loop (20Hz or 30Hz configurable)
- Room WebSocket for `submitAction` and broadcasts
- Seq-numbered `gameAction` / `gameSnapshot` messages
- Quiescence detection and auto-finish
- Optional idle timeout for abandoned matches
- Client-drive mode: relay + verify (no host ticks)
- Optional `tickSync: 'snapshot'` - snapshot ticks instead of actions

**Client Libraries:**
- `createTickRoomWebSocketClient` - Room socket with ping/RTT
- `createActionSyncClient` - Seq-based state sync
- `createTickRoomMatchSession` - Full wire-up (connect + sync + gap recovery)
- `createLocalTickSession` - Browser-only mode for solo play

**Pages Integration:**
- `createTickRoomPagesClient` - HTTP API (start/stop/resign/load)
- `createTickRoomPagesStorage` - Hybrid PENDING/ACTIVE/COMPLETED persistence

### Rematch System (ADR 0017)

Shared rematch infrastructure for multi-human games:

- **Sibling game creation** - Idempotent via `rematchGameId` on source
- **Arrival lobby** - Multi-human rematches stay PENDING until humans arrive
- **Arena rematch** - Only initiator seated, others via Join or Rematch
- **Party rematch** - All humans seated, waits for arrival
- **Shared components**:
  - `createRematchRouteKit` - HTTP route factory
  - Rematch helpers: arrival tracking, seat copying, link management
  - Client API: `postRematch`, `postRematchArrive`

### Named-Seat Party Game Helpers

Shared infrastructure for colored named-seat party games:

- **Named Seat Party Route Kit** - Bundled join + player-event routes
- **Color-seat helpers** - `createNamedSeatLobbyReadyApplyJoin` with color assignment
- **Lobby storage interface** - `loadLobbyGame` + `loadGame` + versioned `saveGame`
- **Client API helpers** - `fetchNamedSeatGameState`, `postNamedSeatJoin`, etc.
- **Player session** - `useNamedSeatPlayerSession` composable

### Action Sync Protocol (ADR 0005)

Framework-provided protocol for efficient state synchronization:

- **Seq numbering** - Monotonic action sequence per game
- **Incremental updates** - `gameAction` instead of full snapshots
- **Gap recovery** - Request snapshot on missing seq
- **Client helpers** - `createActionSyncClient` applies actions with seq
- **Seq utilities** - Comparison, gap detection, duplicate filtering

## 🧩 Package Dependencies and Integration

### Dependency Flow

```
Game Packages
    ↓ import
shared-ui (components, composables)
    ↓ import
multiplayer-framework (types, helpers, clients)
    ↓ runtime
Cloudflare Workers + Durable Objects + KV
```

### Game Package Integration Points

Each game package integrates with the framework through:

**Storage:**
- Implement or use factory-created storage adapters
- Call framework route factories with game-specific logic
- Use hybrid loaders for DO + KV reads

**WebSocket:**
- Create typed notifier via `createActionSyncGameWebSocketNotifier` or `createRedactedGameWebSocketNotifier`
- Subscribe clients with `WebSocketClient` from framework
- Handle `gameUpdate`, `gameStarted`, `playerJoined`, etc. messages

**UI:**
- Import `WaitingRoomShell` or waiting room components from `shared-ui`
- Use `useWaitingRoomSync` for roster updates
- Import lobby components for open games list

**Routes:**
- Use route factories for join/start/leave/disconnect/rematch
- Provide game-specific adapters (storage, validation, activation)
- Framework handles HTTP boilerplate, OCC, and notifications

**Arena Games Only:**
- Implement thin Tick Room adapter (reduce, parse, validate)
- Create room DO class via `defineTickRoomDurableObject`
- Wire client with `createTickRoomMatchSession`
- Use `createTickRoomPagesStorage` for lifecycle

## 🏛️ Architecture Decision Records

Key ADRs that shaped the framework:

- **[ADR 0001](docs/adr/0001-monorepo-shared-multiplayer-framework.md)** - Monorepo with shared framework
- **[ADR 0002](docs/adr/0002-cloudflare-workers-durable-objects-kv.md)** - Cloudflare Workers stack
- **[ADR 0003](docs/adr/0003-shared-game-state-durable-object.md)** - Shared game-state DO
- **[ADR 0004](docs/adr/0004-local-dev-single-websocket-do.md)** - Single WebSocket DO in dev
- **[ADR 0005](docs/adr/0005-action-sync-protocol.md)** - Action sync protocol with seq
- **[ADR 0011](docs/adr/0011-waiting-room-notify-contract.md)** - Dual-channel waiting room notify
- **[ADR 0013](docs/adr/0013-tick-room-host.md)** - Tick Room Host for arena games
- **[ADR 0015](docs/adr/0015-pending-lobby-on-shared-game-state-do.md)** - PENDING lobby authority on DO
- **[ADR 0017](docs/adr/0017-shared-rematch.md)** - Shared rematch with arrival lobby
- **[ADR 0018](docs/adr/0018-game-search-package.md)** - Shared turn-based AI search

See [docs/adr/](docs/adr/) for complete list and game-specific ADRs in package directories.

## 📚 Documentation Map

- **[CLAUDE.md](CLAUDE.md)** - Development commands, tech stack, monorepo structure
- **[CONTEXT-MAP.md](CONTEXT-MAP.md)** - Domain glossaries per package
- **[packages/multiplayer-framework/CONTEXT.md](packages/multiplayer-framework/CONTEXT.md)** - Platform ubiquitous language (definitive glossary)
- **[packages/shared-ui/DESIGN.md](packages/shared-ui/DESIGN.md)** - Design system and component catalog
- **[docs/adr/](docs/adr/)** - Architecture decision records
- **Package-specific CONTEXT.md** - Domain glossary per game
