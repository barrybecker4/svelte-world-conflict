---
status: accepted
---

# Shared game-state Durable Object keyed by gameId

Authoritative persisted game blobs live in one `SharedGameStateDO` instance (singleton name `game-state`), with storage keys `record:${gameId}` rather than one game-state DO per game. WebSocket DOs handle sessions and notifications; they read/write state through this shared store. When a game is completed or deleted, callers must invoke `DELETE /state?gameId=...` so the key is removed and memory is reclaimed—especially important in local dev where DO instances are not evicted. A per-game state DO would multiply instances and worsen OOM during long `wrangler dev` sessions.

Implementation: [packages/multiplayer-framework/src/worker/SharedGameStateDO.ts](../../packages/multiplayer-framework/src/worker/SharedGameStateDO.ts).
