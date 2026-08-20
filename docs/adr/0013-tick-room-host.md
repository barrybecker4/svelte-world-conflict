---
status: accepted
---

# Tick Room Host in multiplayer-framework

## Context

Tank Battle and Space War each ship nearly identical alarm-driven Durable Object “room” classes (~500 lines) plus twin room WebSocket clients. Game-specific surface is small (`reduce`, quiescence, parse, resign validation, KV prefix, optional migrate/stats). Duplicating the host caused drift risk on tick notify policy, quiescence, and finish lifecycle.

ADR 0005 already defines action-sync and the Tank Battle room-DO authority model. Singularity’s GameRoom (ADR 0010) uses interval ticks and HTTP-proxied mutations — a different authority shape.

## Decision

1. Extract a shared **Tick Room Host** Module into `multiplayer-framework` at import path `multiplayer-framework/worker/tickRoomHost` (not the Cloudflare worker entry `worker/index.ts` — wrangler rejects non-handler exports): `defineTickRoomDurableObject` for production DO classes and `createTickRoomHost` with injectable ports for tests.

2. **Game packages** supply adapters: `reduce`, `isQuiescent`, `parseClientAction`, `validateResign`, tick ms, KV binding/prefix, notify URL, optional `migrateRecord` / `onGameCompleted`.

3. Extract a shared **Tick Room WebSocket client** (`createTickRoomWebSocketClient`) for subscribe / reconnection / ping / `submitAction`.

4. **Out of scope:** Singularity GameRoom, Pages-authoritative turn games, LLM snapshot games, shared physics.

## Consequences

- Tick/notify/quiescence bugs fixed once for arena games
- Tank Battle and Space War room DOs become thin adapters
- Room DO fail-fast (ADR 0005) unchanged — no KV-side simulation fallback

## Amendment — gap recovery (2026-07)

Seq gaps during ACTIVE play recover via a client `requestSnapshot` message on the **room WebSocket**; the host replies with `gameSnapshot` to that session. HTTP `GET /api/game/:id` is bootstrap-only (page load), not a play-time sync or polling channel. Duplicate/stale actions are ignored; overlapping gap recovery is single-flight. If the room socket is down, surface a connection error rather than falling back to HTTP.

## Amendment — client-action broadcast order + snapshot retry (2026-08)

Host `submitAction` broadcasts `gameAction` **before** awaiting DO `storage.put` (same ordering as `tickFrame`). Awaiting persist first serialized the alarm queue behind high-rate inputs (e.g. mallet samples) and produced tick bursts that a single client WebSocket could miss — visible as one browser frozen on stale puck/scores until a later snapshot. Tick Room Match Session also retries `requestSnapshot` if the host does not answer within a short timeout (single-flight still applies between attempts).

## Amendment — tickSync snapshot (2026-08)

Server-drive rooms may set `tickSync: 'snapshot'` so each alarm publishes a room-WS `gameSnapshot` instead of a sequenced `tickFrame` `gameAction`. Snapshots accept newer seq without contiguous action replay, so a missed `malletSample` cannot leave one client on stale scores/poses for more than one tick. Web Hockey uses this mode; Splash keeps decorated `gameAction` ticks; client-drive rooms are unchanged.

## Amendment — snapshot ticks + host-only inputs (2026-08)

For high-rate physics rooms (Web Hockey):

1. **`relayClientActions: false`** — host still reduces client inputs and bumps `actionSeq`, but does not fan them out as `gameAction`. Peers adopt poses/scores from the next tick snapshot (~one tick), so dropped mallet samples cannot open seq-gap freezes. Resign / idleTimeout still relay.
2. **Throttled fire-and-forget DO persist** on high-rate client actions (same `doStorageThrottleMs` as ticks). Awaiting `storage.put` on every mallet sample serialized the alarm queue and produced tick bursts. Resign / idle / finish / start still await persist.
3. **`projectTickSnapshot`** — optional projector used only on the alarm snapshot path to omit static geometry (e.g. table walls/vertices). Subscribe / `requestSnapshot` / finish still send full state; clients merge slim tables onto the last full table.

Redeploy the **room worker** and Pages together — Pages-only deploys leave the old host behavior live.

## Amendment — Tick Room Match Session (2026-07)

Client wire-up (connect + ping, apply `gameSnapshot` / `gameAction`, single-flight gap recovery) lives in `createTickRoomMatchSession` (`multiplayer-framework/client`). **Game packages** inject room + sync adapters and error copy; presentation (vision, FX, overlays) stays outside. See platform CONTEXT — **Tick Room Match Session**.

## Amendment — client-driven tick sync (2026-08)

For `tickDrive: 'client'`, the host is an action relay that stamps `atTick` and fans out actions; clients run local ticks. Sync rules in the match session:

1. Buffer actions with `atTick > simTick`; apply when local sim reaches that tick (before `tickFrame`).
2. Apply immediately when `atTick === simTick`.
3. If `atTick < simTick`, **do not** late-apply into current state — single-flight `requestSnapshot` so the client adopts host action-log rebuild (same authority as checksum mismatch).
4. When behind host wall clock (`matchStartAt` + `tickMs`), burst local catch-up ticks (capped) rather than leaving inputs visually stale.

Match completion remains host-verified via action-log replay on `reportFinished`.

## Amendment — Tick Room Pages Client + Storage (2026-07)

Pages-side room HTTP (`createTickRoomPagesClient`) and hybrid PENDING/ACTIVE/COMPLETED persistence (`createTickRoomPagesStorage`) live in `multiplayer-framework/server`. **Game packages** keep thin `*RoomClient` adapters, seat ops, open/active lists, stale scan, and `deleteGame`. Optional `onAfterSave` covers cache/stats/completed logging. See platform CONTEXT — **Tick Room Pages Client** / **Tick Room Pages Storage**.
