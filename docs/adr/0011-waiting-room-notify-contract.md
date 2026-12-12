---
status: accepted
---

# Waiting room notify contract

In-game waiting rooms subscribe to the per-game WebSocket channel (`gameId`). Open-game lists subscribe to the lobby channel (`lobby-{gameIdentifier}`). A roster change while the game is still accepting players must notify **both** channels or seated clients will not see new players until they reconnect.

## Server

On any lobby roster change (join, leave, disconnect while `PENDING`):

1. Always send **`gameUpdate`** to `{gameId}` (in-room waiting room channel).
2. Always send the matching **lobby channel** message (`lobbyGameUpdated` or `lobbyGameRemoved`).
3. On auto-start or host start: also send **`gameStarted`**.

Use `notifyLobbyRosterChange()` from `multiplayer-framework/shared` to enforce this branching.

Reference implementation: [packages/depths-and-dragons/src/lib/server/game/joinGame.ts](../../packages/depths-and-dragons/src/lib/server/game/joinGame.ts).

## Client

In-game waiting room clients should:

1. Subscribe to `{gameId}` via `WebSocketClient`.
2. On `gameUpdate`, `gameStarted`, `playerJoined`, or `playerLeft` → silent refetch (or apply payload when safe).
3. On connect/reconnect → silent refetch.
4. **No interval polling.** A dropped socket is a visible connection state (`onConnectionChange`), not something a poll hides; `WebSocketClient` reconnects and the reconnect triggers the refetch in step 3.

Shared composable: `useWaitingRoomSync` in `shared-ui`.

## Out of scope

Mastery Quest uses a session-worker architecture and is not covered by this contract.
