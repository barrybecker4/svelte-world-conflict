# Space War — CONTEXT

Lobby join mode is **single** (**Join game**). Friends join with the 4-character **Room code**.

## Player-facing terms

- **Ship**: a player's spacecraft with energy, shield energy, momentum, and rotation.
- **Phaser**: short-range instant beam along ship facing; destroys photons in path.
- **Photon torpedo**: slow projectile affected by planet gravity; double phaser damage.
- **Cloak**: ship invisible to opponents; ghosted to the cloaking player; cannot fire while cloaked.
- **Hyperspace**: teleport to a random safe location (costs energy).
- **Planet**: gravity source; solid surface — slow contact drains shields at 2 units/sec, high-speed impact is fatal.

## Match rules

- 1–10 minute time limit; most kills wins (fewest deaths tiebreak).
- Ships respawn after configurable delay (2–10s) at planet-free locations.
- World wraps at 6000×5000 px; each client sees a viewport centered on their ship.
- Idle: presence soft-warn at **45s**; after **90s** without room WS presence from **all** human seats the match force-finishes as idle. Action idle is not used (coasting / orbiting under momentum sends no control edges).

## Language

| Term | Meaning |
| ---- | ------- |
| **Rematch** | Sibling game from a COMPLETED match copying seats and settings. Initiator stays seated; other humans become Open so the lobby lists the game. Idempotent via `rematchGameId`. Solo auto-starts; multi-human waits for join / arrivals (`rematchArrivedSlots`) or host start. |

## Technical

- **playMode**: `local` = browser sim (≤1 human); `room` = Tick Room DO (`resolveTickRoomPlayMode` / **Local Tick Session**).
- **ACTIVE `local`**: browser runs `reduceSpaceWar` at 20 Hz; no SpaceWarRoom. Mid-match progress is checkpointed in the tab (`sessionStorage`) so refresh resumes the same match; finish via `POST /api/game/:id/complete`.
- **ACTIVE `room`**: SpaceWarRoom DO ticks at 20 Hz (`TICK_MS = 50`); room WebSocket for input/sync. Kills/deaths advance the durable checkpoint so a DO restart cannot roll scores back.
- Package: `packages/space-war`
- Room worker port (local): 8792
- Vite port (local): 5182
- Solo / solo+AI do not need the room worker (`npm run dev -w space-war` still starts it; leave it unused for local matches).

### Verify solo skips the room DO

1. Create a 1-human + AI match; create/GET should return `playMode: 'local'`.
2. Room worker stays quiet (no `/start` / no tick alarms).
3. Finish hits `POST …/complete` → COMPLETED in KV.
4. Control: 2+ humans still use the room at 20 Hz.
