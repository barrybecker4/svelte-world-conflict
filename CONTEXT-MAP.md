# Context Map

This monorepo has one **shared multiplayer platform** context and separate **game** contexts (one per installable game package). Platform terms live in the framework glossary; rules, lobby copy, and game-specific nouns belong in each game's own `CONTEXT.md` when that package gets a glossary.

## Contexts

- [Multiplayer platform](./packages/multiplayer-framework/CONTEXT.md) — real-time sync, persisted game state, WebSocket worker, storage seams used by every game package
- [Account platform](./packages/account-platform/CONTEXT.md) — optional **Platform Account**, **Display Name**, newsletter consent, cross-game **SSO Session** (`account.barrybecker4.org`)
- [World Conflict](./packages/world-conflict/CONTEXT.md) — territorial strategy, faith, temples, turns
- [Tic-Tac-Toe](./packages/tic-tac-toe/CONTEXT.md) — minimal grid template game
- [Galactic Conflict](./packages/galactic-conflict/CONTEXT.md) — real-time space conquest
- [Galactopoly](./packages/galactopoly/CONTEXT.md) — space Monopoly-like board economy
- [Depths & Dragons](./packages/depths-and-dragons/CONTEXT.md) — LLM GM adventure, structured turns
- [@dnd/game-core](./packages/dnd-game-core/CONTEXT.md) — pure rules, maps, and validated diff schemas (appendix to Depths)
- [Fermi Showdown](./packages/fermi-showdown/CONTEXT.md) — Fermi estimation party game
- [Word Shake](./packages/boggle/CONTEXT.md) — multiplayer word search on a shared board (`packages/boggle`)
- [Babble](./packages/babble/CONTEXT.md) — Scrabble-inspired multiplayer word placement (`packages/babble`)
- [Matchwise](./packages/matchwise/CONTEXT.md) — real-time pattern-matching card race (`packages/matchwise`)
- [Sudoku Race](./packages/sudoku-race/CONTEXT.md) — multiplayer competitive/collaborative sudoku (`packages/sudoku-race`)
- [Quantum Tic-Tac-Toe](./packages/quantum-tic-tac-toe/CONTEXT.md) — quantum marks and collapse
- [Barricade](./packages/barricade/CONTEXT.md) — two-pawn race with walls and homes
- [Code Cracker](./packages/code-cracker/CONTEXT.md) — Master + Guessers race
- [Q-Day](./packages/q-day/CONTEXT.md) — toy post-quantum signature teaching game (solo campaign + co-op migration)
- [Into the Singularity](./packages/into-the-singularity/CONTEXT.md) — grand-strategy economic simulation
- [Tank Battle](./packages/tank-battle/CONTEXT.md) — real-time neon tank arena combat
- [Snake](./packages/snake/CONTEXT.md) — multiplayer continuous-heading Snake (1–6)
- [Web Hockey](./packages/web-hockey/CONTEXT.md) — fast multiplayer puck table (2–6, polygon boards)
- [Warfront](./packages/warfront/CONTEXT.md) — Supreme Commander–inspired land RTS (streaming economy, HQ elimination)
- [Space War](./packages/space-war/CONTEXT.md) — real-time space combat arena (energy, phasers, photons)
- [Splash](./packages/splash/CONTEXT.md) — MLS-MPM fluid arena (spigots, occupancy walls, steal-volume scoring)
- [Ethics Check](./packages/ethics-check/CONTEXT.md) — moral-dilemma party game (Reply match, written challenges, jury votes or two-human AI judge)

## Relationships

- **Game package → Multiplayer platform**: Each game package (SvelteKit app under `packages/`) depends on `multiplayer-framework` for WebSockets, notify, and authoritative state storage; it owns rules, UI, and the shape of **Game state**.
- **Account platform → Multiplayer platform**: Account storage and magic-link helpers live in `multiplayer-framework`; the account app owns login/profile UX. ADR: [0016](docs/adr/0016-platform-player-accounts.md).
- **Game package → Account platform**: Games may recognize an **SSO Session** to pre-fill a **Display Name** or unlock registered perks; **Guests** always remain able to play. Pilot: Galactic Conflict.
- **Open lobby → Lobby update**: Games with joinable slots use shared lobby primitives (`createLobbyNotifier`, `reduceLobbyGames` in `multiplayer-framework/shared`) so roster changes close slots for other viewers in real time. See [Multiplayer platform CONTEXT](./packages/multiplayer-framework/CONTEXT.md) — **Lobby update** and **Lobby lifecycle**.
- **Game → gameId**: Every **Game** is addressed internally by a stable `gameId` across Pages API routes, KV metadata, the shared game-state store, and **WebSocket session** routing. Players see a 4-character **Room code**.
- **Player / Host → Game**: **Players** join a **Game**; the **Host** is the signed-in **Platform Account** that created it (where the game requires hosting entitlement).
- **World Conflict ↔ Galactic Conflict**: Both are conquest strategy games; World Conflict uses turns and regions, Galactic Conflict uses real-time **Planets** and **Armadas** (see each package `CONTEXT.md`).
- **Tic-Tac-Toe ↔ Quantum Tic-Tac-Toe**: Shared multiplayer shell; quantum game extends the grid glossary with spooky/collapse terms and cross-references tic-tac-toe for shared board words.
- **Depths & Dragons → @dnd/game-core**: Pure rules and scenario data live in `packages/dnd-game-core` ([CONTEXT.md](./packages/dnd-game-core/CONTEXT.md)); product and structured-turn vocabulary live in [Depths CONTEXT.md](./packages/depths-and-dragons/CONTEXT.md) and `AGENTS.md`.
- **New game package**: Add `packages/<game>/CONTEXT.md` before the first major feature work; link it here under **Contexts**.

## Architecture decisions (naming anchors)

These ADRs record *why* the platform is shaped this way; they are not duplicated in `CONTEXT.md`:

| ADR | Slug | Topic |
| --- | --- | --- |
| 0001 | [monorepo-shared-multiplayer-framework](docs/adr/0001-monorepo-shared-multiplayer-framework.md) | Monorepo, framework vs game packages |
| 0002 | [cloudflare-workers-durable-objects-kv](docs/adr/0002-cloudflare-workers-durable-objects-kv.md) | Workers, Durable Objects, KV |
| 0003 | [shared-game-state-durable-object](docs/adr/0003-shared-game-state-durable-object.md) | Shared game-state store keyed by `gameId` |
| 0004 | [local-dev-single-websocket-do](docs/adr/0004-local-dev-single-websocket-do.md) | Single WebSocket DO in local dev |
| 0011 | [waiting-room-notify-contract](docs/adr/0011-waiting-room-notify-contract.md) | Dual-channel notify for waiting room roster sync |
| 0013 | [tick-room-host](docs/adr/0013-tick-room-host.md) | Shared alarm-driven Tick Room Host for arena games |
| 0015 | [pending-lobby-on-shared-game-state-do](docs/adr/0015-pending-lobby-on-shared-game-state-do.md) | PENDING lobby authority on SharedGameStateDO (cross-region) |
| 0016 | [platform-player-accounts](docs/adr/0016-platform-player-accounts.md) | Optional Platform Accounts, SSO cookie, Resend newsletter |
| 0019 | [q-day-pure-core-and-toy-crypto](docs/adr/0019-q-day-pure-core-and-toy-crypto.md) | Q-Day in-package pure core, toy crypto, no session worker |
