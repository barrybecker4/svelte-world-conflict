# Splash — CONTEXT

Lobby join mode is **single** (**Join game**). Friends join with the 4-character **Room code**.

## Player-facing terms

- **Soup**: the packed particle fluid rendered on the arena (colored drops falling from spigots).
- **Occupancy**: fixed structures players paint (tinted + bordered in the builder's color); water flows around them with slip.
- **Spigot**: top-of-grid emitter for each player's color.
- **Hole**: bottom drain for each player; opponent-color fluid through your hole scores.
- **Hole mouth**: the shared physics+display band of a Hole — column test, drain removal Y, and the Soup Y remap so snapshots show liquid clearing the gap.
- **Steal volume**: opponent fluid drained through your hole (primary score).
- **Own drained**: your own color drained through your hole (tiebreak — less is better).
- **Power**: recharge meter spent to build or destroy cells.
- **Paint mode**: `build` (add occupancy) or `destroy` (erase occupancy).
- **Paint stroke**: one apply of build/destroy cells that spends Power, mutates Occupancy, and updates the paint indicator and Match cues when cells actually change.
- **Match cue**: one-tick authoritative sound event on match state for clients to play (flow, splash, build, destroy). Not Steal volume popups or victory fanfare.
- **Stream speed**: how fast soup leaves each spigot (lower is denser and slower).
- **Viscosity**: how syrupy the soup is (higher sticks and piles like maple syrup; lower sprays and splashes like water).

## Match rules

- 1–4 players (human or AI); 1–5 minute match (`settings.matchMinutes`).
- **Render method** (`settings.renderMethod`): **Particles** (rects) or **Splat with threshold** (quadratic kernel + density cutoff), chosen in match config.
- **Stream speed** (`settings.spawnSpeed`): match-config slider; lower packs the stream denser for splat rendering.
- **Viscosity** (`settings.viscosity`): match-config slider; low-to-mid flows like water on ramps, high sticks and piles like maple syrup.
- Most **steal volume** wins; fewer **own drained** breaks ties; multiple winners → draw banner.
- Gutters (2 cells at the sides, 4 at the top so a 2-cell overflow sits below each spigot) and hole mouths cannot be painted.
- Build costs less power per cell than destroy; painting stops when power is empty.

## Technical

- **SplashState**: `gameId`, `players` (stealVolume/ownDrained), `seats` (power/paintMode/paintIndicator), `fluid` `{soupB64, occupancyB64, particleCount}`, `settings` `{matchMinutes, renderMethod, spawnSpeed, viscosity}`, phase `countdown|playing|finished`, `winnerSlotIndices`. Host SplashSim is keyed by `gameId` (off-state; not persisted as `simPersist`). Occupancy cells store builder as 1-based compact player index (nibble-packed on the wire).
- **Actions**: `paint` (Paint stroke), `setPaintMode`, `tickFrame` (optional soup snapshot), `resign`, `idleTimeout`.
- **Grid**: `GRID_N=80`, `TICK_MS=100` (10 Hz), `MAX_PLAYERS=4`.
- Particle contact keeps soup at ~1-cell rest spacing so piles occupy volume and overflow (Jp-based Tait pressure does not see packing density). Side gutters use the same rest. A wall window next to a packed gutter flows into the emptier room; seepage still pulls a full basin into an empty gutter. Open basins are not vacuumed into the gutter. Only a floor that seals continuously to a gutter is blocked underneath, so a thick wall lip or staircase is not treated as a sealed crawlspace.
- **MPM modules**: MLS-MPM loop in `SplashSim.ts`; Occupancy under `mpm/occupancy/` (`grid`, `flow`, `collide`, `overflowSpill`, `overflowSeepage`); emit/drain in `emitDrain.ts`; particle contact in `particleContact.ts`.
- **playMode**: `local` = browser sim (≤1 human); `room` = Tick Room DO.
- **Rematch**: Sibling game from a COMPLETED match copying seats and settings. Initiator stays seated; other humans become Open so the lobby lists the game. Idempotent via `rematchGameId`. Solo auto-starts; multi-human waits for join / arrivals (`rematchArrivedSlots`) or host start.
- **ACTIVE `local`**: browser runs `reduceSplash` at 10 Hz; no SplashRoom. Mid-match progress is checkpointed in the tab (`sessionStorage`) so refresh resumes the same match; finish via `POST /api/game/:id/complete`.
- **ACTIVE `room`**: SplashRoom DO ticks at 10 Hz; room WebSocket for input/sync. Steal/own scores and dam occupancy advance the durable checkpoint so a DO restart cannot roll them back.
- Package: `packages/splash`
- Room worker port (local): 8796
- Vite port (local): 5189
- Solo / solo+AI do not need the room worker (`npm run dev -w splash` still starts it; leave it unused for local matches).

### Verify solo skips the room DO

1. Create a 1-human + AI match; create/GET should return `playMode: 'local'`.
2. Room worker stays quiet (no `/start` / no tick alarms).
3. Finish hits `POST …/complete` → COMPLETED in KV.
4. Control: 2+ humans still use the room at 10 Hz.
