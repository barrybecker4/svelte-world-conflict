# Web Hockey — CONTEXT

## Player-facing terms

- **Mallet**: the player's circular striker; press-drag to move; clamped to your half of the table.
- **Puck**: the shared disc; coasts with configurable friction (None / Low / Normal / High); bounces off walls.
- **Goal**: aperture on your edge (~30% of edge). Your view always places your goal at the bottom.
- **Face-off**: after countdown and after each goal — puck at center with slow random drift; short freeze. Implemented by `simulation/faceoff` (`beginFaceoff`).
- **Table**: shape depends on seat count — 2 portrait rectangle, 3/6 hexagon, 4 square, 5 pentagon. Built by `table/buildTable`; Mallet zones by `table/malletZone`; seat view by `table/viewTransform`.

## Match rules

- Host picks 2–6 seats, score-to (3/5/7/9/11, default 7), and puck friction (None/Low/Normal/High, default Normal). All seats must be Human or AI before start.
- **2 players:** classic last-touch scoring (own goal credits opponent).
- **3+ players:** last-touch into own goal → every other active player +1; into another's goal → scorer +1, victim −1 (negatives allowed).
- Resign / disconnect eliminates the seat and **seals** that goal as a wall.
- When the **last human** leaves (resign or disconnect), the match ends immediately — AI does not keep playing alone.
- Idle: presence soft-warn at **45s**; after **90s** without room WS presence an absent human seat is **resigned** (not the whole match). Action idle is not used (defending without a held pointer sends no mallet samples). Refresh does **not** resign (room WS drop is temporary).
- Local (`playMode: local`) progress is checkpointed in the tab (`sessionStorage`) so refresh resumes the same match.
- Scoring and elimination live in `match/` (`goalScoring`, `elimination`) — not under physics.

## Language

| Term                  | Meaning                                                                                                                                                                                                                                                                                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Room code**         | Short 4-character party code (no I/O/0/1) shown with QR/share in the waiting room; friends join by typing it on home.                                                                                                                                                                                                                                              |
| **Play with friends** | Home CTA that joins the newest open lobby with seats, or creates a max-seat party lobby. Match starts only when the host presses Start (not when the room fills).                                                                                                                                                                                                  |
| **Rematch**           | Sibling game from a COMPLETED match copying seats and settings. Initiator stays seated; other humans become Open (`reservedFor` keeps names) so the lobby lists the game. Idempotent via `rematchGameId`. Room peers get `rematchCreated` over WebSocket (no poll). Solo auto-starts; multi-human waits for join / arrivals (`rematchArrivedSlots`) or host start. |

## Technical

- **playMode**: `local` = browser sim (≤1 human); `room` = Tick Room DO at **30 Hz** with `tickSync: 'snapshot'`, `relayClientActions: false`, and projected tick snapshots (static table geometry omitted on ticks; clients merge). Missed mallet inputs cannot desync scores across browsers for more than one tick. **Redeploy the room worker** when changing host sync — Pages alone is not enough.
- Speculative client prediction on **own** mallet hits uses `speculateMalletHit` → same `moveMallet` (clamp → sweep → contact) as the DO; DO is authoritative for puck/walls/goals.
- **Goal attribution**: a Goal crossing only Face-offs and awards points when `lastTouchSlot` is set and not eliminated. Unattributed crossings are ignored (Puck contained; no Goal SFX / Face-off).
- Human and AI Mallet motion share `moveMallet` (clamp → sweep → contact) so fast moves cannot tunnel the Puck.
- Sim RNG for Face-off drift lives in `simulation/stateRng` (not under `ai/`).
- Package: `packages/web-hockey`
- Room worker port (local): **8795**
- Vite port (local): **5188**
