# Warfront — CONTEXT

Supreme Commander–inspired land RTS: streaming mass/energy, HQ elimination, and a land tech tree researched at Research Plants. Lobby join mode is **single** (**Join game**). Friends join with the 4-character **Room code**.

## Language

**Arena**:
The land battlefield (walkability grid + optional water + theme). Players see a camera viewport; the minimap shows the full arena.

**Pathfind budget**:
Per `tickFrame` cap on full A* searches so AI wave repaths cannot freeze the sim. Exhausted slots defer pathing to a later tick (clear path; no wall-driving steer). Player orders outside the tick are uncapped. Stuck recovery may force a search. Owned by `game/simulation/units/movement.ts` (`runWithPathfindBudget`).

**Team**:
Fixed lobby grouping of commanders who share a `teamId`. Allies share fog vision, do not auto-attack each other, and can assist/repair and share shield cover. Economies and research stay per-commander. Free-for-all assigns each commander a unique team.
_Avoid_: alliance (implies mid-match diplomacy)

**Rematch**:
Sibling game from a COMPLETED match copying seats, teams, spawn indexes, and settings. Initiator stays seated; other humans become Open so the lobby lists the game. Idempotent via `rematchGameId`. Solo auto-starts; multi-human waits for join / arrivals (`rematchArrivedSlots`) or host start.

**River / water**:
Terrain that most units cannot enter. **Engineers** and **Scouts** may **ford** water at reduced speed; all other units must cross at a **bridge**.

**Bridge**:
A fixed dry land gap across a river. Bridges are map features (not buildable). Structures may be placed on bridges; they count as land.

**HQ (Command Nexus)**:
Each player's starting fortified headquarters. Unrebuildable — destroy it and that player is eliminated. The first HP loss in an attack warns you (toast, sound, minimap pulse); F jumps the camera home.

**Mass / Energy**:
Streaming resources. Extractors and power plants produce income per second; construction and production drain per second. If drain exceeds income + storage, builds stall rather than cancel.

**Mine**:
A mass deposit on the map. Build a **Mass Extractor** on it to harvest.

**Engineer**:
Construction unit. Places structure blueprints and builds them over time; multiple engineers can assist the same job. Right-click a damaged own unit or complete structure to **repair** it (same build power and resource drain as construction). **On-site** builders show a **build beam** (power line) to the target while contributing build power. Queued blueprints (not yet begun) cannot be damaged by enemies; once construction progress starts they can be destroyed. Engineers can **ford** rivers (reduced speed); they cannot build on water. On-site rules, build/assist power, construction/repair drains, and the build-beam / build-hum read model live in `game/simulation/construction/constructionWork.ts` — shared by economy, approach movement, Commander orders (path-start), renderer beams, and build-hum audio.

**On-site**:
Engineer close enough to contribute build/repair power and show a **build beam** (settle range includes path-arrival pads). Same gate for economy power, beams, and build hum.

**Land Factory**:
Produces combat and support units; can **auto-build** one or more chosen types (round-robin) whenever idle and resources allow.

**Tech tree**:
The directed graph of research projects the player browses in the overlay.
_Avoid_: milestone, tech tier, T1–T3 (as research labels)

**Research project**:
One node on the tech tree — an unlock or a permanent upgrade.
_Avoid_: research points, RP

**Research Plant**:
Structure that contributes to the player's collective researching ability. Capacity is split equally across all selected research projects; completed projects apply for that player. Lifecycle (plant presence, active selection, timed progress, unlock + HP top-up) lives in `game/research/researchPlant.ts` — shared by reduce, economy tick, AI, and the tech-tree HUD. Presentation helpers live under `game/ui/research/`.

**Experimental units** (Plasma Siege Engine, Infernal Howitzer, Storm Colossus):
Late-game assault units unlocked via separate tech-tree projects after Heavy Vehicles. Land combat research upgrades do not affect them. Each trades off range, durability, and splash differently.

**Shield Generator**:
Structure that projects a damage-absorb shield for nearby friendlies.

**Shield pool**:
Shared absorb hit points for friendlies inside a Shield Generator's radius.

**Hold Fire**:
Stationary Artillery / Heavy Artillery command that stops auto-acquiring and firing until the player resumes with Fire. Does not apply to towers.

**Stop**:
Clears a mobile unit's orders and holds fire (no idle auto-acquire) until the next attack or attack-move order. Click/right-click ground issues a move (no engage); use Attack-Move (A) to advance while engaging.

**Move** / **Attack-Move**:
A **Move** (right-click ground; tap on touch) travels without firing or chasing, even under fire. An **Attack-Move** (A key or the command panel's Attack-Move button, then click ground) engages and chases any enemy within vision/weapon range, then resumes toward the destination. Factory rally points and the AI use Attack-Move.

**Selection gestures**:
Left-drag box-selects (Shift adds to the selection). Double-click selects all own entities of that type in the current view. Ctrl/Cmd+A selects all combat units (engineers excluded). The in-match **Controls** list (`?` / F1 or the HUD `?` button) is built from `game/ui/controlsReference.ts`.

**Demolish**:
Destroy selected owned units or non-HQ structures and reclaim 75% of their remaining build value (scaled by construction progress / HP). Incomplete blueprints and factory production in progress are included.

**Commander order**:
A match-time instruction issued by a commander: unit move / attack-move / attack / build / assist, **Stop**, **Hold Fire**, Land Factory queue / auto-build / rally, place-structure, or **Demolish**. Humans and AI issue the same orders through one apply path (`game/actions/commanderOrders.ts`); the wire still uses `WarfrontAction` types. Research project selection stays on the Research Plant lifecycle.
_Avoid_: command (alone — collides with `CommandController` and wire `type: 'command'`)

**Fog of war** (optional):
Terrain and mines stay visible; enemy units are hidden outside friendly vision; previously seen enemy buildings appear as ghosts. Selected move and attack-move routes stay drawn through fog, including the bridge detour.

**Scorched earth** (optional fade):
Cosmetic explosion scorch marks on the arena. Lobby setting controls how long they linger before fading (1 minute, 5 minutes, or never).

## Match rules

- Free-for-all or fixed **teams** (lobby setting). FFA is the default: each commander is on their own team.
- In a free-for-all, a commander's finish place is fixed when their HQ falls (winner is 1st).
- **Team**: commanders who share a `teamId`. Allies do not attack each other, share fog vision, and can assist/repair and cover with shields. Economies and research stay per-commander.
- Last team with a standing HQ wins. Eliminated players lose remaining units/structures but still share a team Victory if teammates win.
- Unit cap per player (default 100, configurable 25–2000).
- Game speed is a lobby setting (default 1×); typical match length ~15–25 minutes at 1×.

## Arenas

| Id | Name | Theme | Players |
| --- | --- | --- | --- |
| `saltFlats` | Salt Flats | Salt | 1–2 |
| `dustbowl` | Dustbowl | Desert | 1–4 |
| `frostRift` | Frost Rift | Frozen | 2–4 |
| `cinderfields` | Cinderfields | Volcanic | 1–8 |
| `rivergate` | Rivergate | Wetland | 1–6 |

Mines are scattered randomly inside designated zones each match; spawn positions are symmetric. Rivergate splits the map into six wedges with three rivers (adjacent ends joined near a dry hub) and one fixed bridge per radial leg; engineers and scouts can ford water.

## Units and structures

**Structures:** HQ, Land Factory, Power Plant, Mass Extractor, Defense Tower, Stationary Artillery, Research Plant, Heavy Tower, Heavy Artillery, Shield Generator.

**Starting units:** Engineer, Scout, Tank, Mobile Artillery.

**Research unlocks:** Heavy Tank, Rocket Truck, Plasma Siege Engine, Infernal Howitzer, Storm Colossus, Advanced Defense structures, Heavy Artillery, Shield Generator, land/structure combat upgrades, economy and engineer upgrades.

## Technical

- **playMode**: `local` = browser sim (≤1 human); `room` = Tick Room DO (`resolveTickRoomPlayMode` / **Local Tick Session**).
- **ACTIVE `local`**: browser runs `reduceWarfront` at 10 Hz; no WarfrontRoom. Finish via `POST /api/game/:id/complete`.
- **ACTIVE `room`**: server tick **10 Hz** (`TICK_MS = 100`) in `WarfrontRoom` Durable Object
- Sync: action relay + deterministic local reducer (same pattern as Tank Battle)
- Commander orders: `game/actions/commanderOrders.ts` (humans via `reduceWarfront`, AI via apply helpers inside `tickFrame`)
- Engineer construction: `game/simulation/construction/constructionWork.ts` (on-site, build power, construction/repair drains, build-beam / build-hum read model)
- Arena movement / pathfind budget: `game/simulation/units/movement.ts` (`runWithPathfindBudget` wraps AI + simulateTick)
- Research Plant lifecycle: `game/research/researchPlant.ts` (see Language)
- Client render: **PixiJS v8** (WebGPU/WebGL), authored sprites + spritesheets (`static/art/`), LOD by zoom, fog overlay, canvas minimap
- Client **MatchSession**: room WebSocket (or local tick session) + action sync + fog vision + audio/FX (Arena HUD stays in Svelte)
- Package: `packages/warfront`
- Shared lobby WebSocket worker (local): **8787** (started by `npm run dev`)
- Room worker port (local): **8793**
- Vite port (local): **5186**
- Solo / solo+AI do not need the room worker.

### Verify solo skips the room DO

1. Create a 1-human + AI match; create/GET should return `playMode: 'local'`.
2. Room worker stays quiet (no `/start` / no 10 Hz alarms) for the whole match — largest savings vs room mode because the economy never quiesces.
3. Finish hits `POST …/complete` → COMPLETED in KV.
4. Control: 2+ humans still use WarfrontRoom at 10 Hz.

Production billing: Cloudflare dashboard → room worker → Durable Objects requests (local `wrangler` is unbilled).
