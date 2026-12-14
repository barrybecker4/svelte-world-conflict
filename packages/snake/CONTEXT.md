# Snake — CONTEXT

Real-time multiplayer Snake for 1–6 players (human or AI). Continuous heading, configurable turn angle, last-alive rounds.

## Core terms

| Term                  | Meaning                                                                                                                                                                                                                                                                                                                                 |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Game**              | A lobby or active match identified by `gameId` (`sn-` prefix).                                                                                                                                                                                                                                                                          |
| **Snake**             | A player's body: head-first polyline with heading, length, and thickness.                                                                                                                                                                                                                                                               |
| **Heading**           | Direction of travel in radians; always moves forward each tick.                                                                                                                                                                                                                                                                         |
| **TurnAngle**         | Degrees rotated per Left/Right (or A/D) keydown (10–90, step 10).                                                                                                                                                                                                                                                                       |
| **Thickness**         | Render width and collision diameter; unit for growth, speed, and food size.                                                                                                                                                                                                                                                             |
| **Speed**             | Movement rate in body-widths per second (0.1–10, step 0.1; default 5). World speed = speed × thickness.                                                                                                                                                                                                                                 |
| **GrowthPerFood**     | Length gained per food, in thicknesses (0.1–10; default 1.0).                                                                                                                                                                                                                                                                           |
| **Food**              | All apples or all rats per arena (`foodKind`); diameter equals thickness.                                                                                                                                                                                                                                                               |
| **Wrap**              | Toroidal board when enabled; otherwise walls kill and are drawn.                                                                                                                                                                                                                                                                        |
| **HeadOnMode**        | `mutual` (default) or `longerWins` for head–head collisions.                                                                                                                                                                                                                                                                            |
| **Round**             | Until one snake remains (or solo death). Last alive wins the round.                                                                                                                                                                                                                                                                     |
| **Match**             | 1–10 rounds; most round wins wins; tie-break peak length.                                                                                                                                                                                                                                                                               |
| **Seat / AI**         | Lobby slots: Set, AI (easy/medium/hard), Open, Disabled.                                                                                                                                                                                                                                                                                |
| **Room code**         | Short 4-character party code (no I/O/0/1) shown with QR/share in the waiting room; friends join by typing it on home.                                                                                                                                                                                                                   |
| **Play with friends** | Home CTA that joins the newest open lobby with seats, or creates a max-seat party lobby. Match starts only when the host presses Start (not when the room fills).                                                                                                                                                                       |
| **playMode**          | `local` = browser sim (≤1 human); `room` = Tick Room DO. Uses framework `resolveTickRoomPlayMode` / **Local Tick Session**.                                                                                                                                                                                                             |
| **SnakeRoom**         | Durable Object action relay for `playMode: room` (`tickDrive: client`).                                                                                                                                                                                                                                                                 |
| **Rematch**           | Sibling game from a COMPLETED match. Initiator stays seated; other humans become Open (`reservedFor` keeps names) so the lobby lists the game. Idempotent via `rematchGameId`. Room peers get `rematchCreated` over WebSocket (no poll). Solo auto-starts; multi-human waits for join / arrivals (`rematchArrivedSlots`) or host start. |

## Rules (v1)

- Start length = 2× thickness; grow by `growthPerFood × thickness` per food.
- Die on wall (if no wrap), own body (neck grace ~1.5 widths), or other bodies.
- Room disconnect: seat kept ~45s with snake going straight and peers shown "reconnecting…". Same seat resubscribe (reload / second tab) cancels resign; grace expiry or explicit quit = resign/death. Dead bodies clear collision immediately and fade for 1s.
- Between rounds: ~3s interstitial, then countdown.

## Realtime architecture

- **PENDING** lobby: Cloudflare KV; shared WebSocket worker (8787) for lobby notify.
- **ACTIVE `local`**: browser runs `reduceSnake` at 20 Hz; no SnakeRoom. Finish via `POST /api/game/:id/complete` → KV COMPLETED + stats.
- **ACTIVE `room`**: `SnakeRoom` DO is an **action relay** for ticks (`tickDrive: client`) — stamps `atTick` on turns/resign/idle, sparse idle alarms only (no 20 Hz `tickFrame` fanout). Clients advance ticks locally (catching up to host wall clock via `matchStartAt` when behind), apply actions at their stamped `atTick` (buffer if ahead; **request host snapshot** if already past — never late-apply into current state), send periodic `stateChecksum`s, and `reportFinished` when the match ends. **Match completion is not client-trusted:** the host **replays the action log** before COMPLETED (rejects forged finishes). Checksum mismatch also pushes `gameSnapshot`.
- **COMPLETED**: KV only.

Local: `npm run dev -w snake` (Vite 5187 + Pages/KV + room 8794). Solo / solo+AI do not need the room worker. With lobby notify: `npm run dev:full -w snake`.

### Verify solo skips the room DO

1. Create/GET returns `playMode: 'local'` for ≤1 human.
2. Room worker stays quiet (no `/start`); finish via `POST …/complete`.
3. Production: Cloudflare dashboard → `snake-room` → Durable Objects requests (compare solo traffic before/after).

## Related

- [Multiplayer platform](../multiplayer-framework/CONTEXT.md)
- [Tick Room Host ADR](../../docs/adr/0013-tick-room-host.md)
