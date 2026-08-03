---
status: accepted
---

# PENDING lobby authority on SharedGameStateDO

Lobby records (`PENDING`) and activation (`PENDING` → `ACTIVE`) are authoritative in the **Shared game-state store** (singleton `SharedGameStateDO`). KV is a write-through backup and open-games index. Tick Room DOs remain authoritative for mid-match simulation after activation.

## Why

Cloudflare KV is eventually consistent. Cross-region joins (e.g. Japan guest, US host) could leave the host’s waiting-room GET/poll reading a stale KV `PENDING` for tens of seconds after the guest’s join/start had already written `ACTIVE` elsewhere. Tick Room `loadGame` previously short-circuited on KV `PENDING` and never probed the room DO, so refresh could not heal until KV replicated.

## Consequences

- PENDING saves write SharedGameStateDO then KV.
- `loadGame` / `loadLobbyGame` merge KV + DO (+ Tick Room when applicable); never trust a lone stale KV `PENDING` when DO/room has a newer roster or `ACTIVE`.
- Open-games list caches may still lag; per-game waiting rooms must not.
- ADR 0011 notify remains the live push path; strong storage is the refresh/poll safety net.

Implementation: [`createTickRoomPagesStorage`](../../packages/multiplayer-framework/src/server/tickRoom/tickRoomPagesStorage.ts), [`namedSeatHybridGameLoader`](../../packages/multiplayer-framework/src/shared/storage/namedSeatHybridGameLoader.ts), [`persistPendingLobbyRecord`](../../packages/multiplayer-framework/src/shared/storage/pendingLobbyRecord.ts). Related: [0003](./0003-shared-game-state-durable-object.md), [0011](./0011-waiting-room-notify-contract.md), [0013](./0013-tick-room-host.md).
