---
status: accepted
---

# Shared game-state Durable Object keyed by gameId

Authoritative persisted game blobs live in one `SharedGameStateDO` instance (singleton name `game-state`), with storage keys `record:${gameId}` rather than one game-state DO per game. WebSocket DOs handle sessions and notifications; they read/write state through this shared store. When a game is completed or deleted, callers must invoke `DELETE /state?gameId=...` so the key is removed and memory is reclaimed—especially important in local dev where DO instances are not evicted. A per-game state DO would multiply instances and worsen OOM during long `wrangler dev` sessions.

KV is eventually consistent, so a just-finished game may not be readable from KV at every edge. Callers that push clients to re-read a finished game pass `delayMs` on the delete: the record stays readable for that window and the DO alarm removes it afterwards.

Implementation: [packages/multiplayer-framework/src/worker/SharedGameStateDO.ts](../../packages/multiplayer-framework/src/worker/SharedGameStateDO.ts).
