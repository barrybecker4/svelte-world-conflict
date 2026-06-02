---
status: accepted
---

# Single WebSocket Durable Object in local development

In production, WebSocket traffic is routed to a Durable Object per `gameId`. In local development (`wrangler dev`), we route all WebSocket connections to one DO named `websocket` instead. Local dev runs every DO in one Node process with in-memory storage and no eviction; one DO per game would accumulate instances overnight and cause OOM. Production behaviour stays per-game; do not “fix” local dev by mirroring production DO fan-out without addressing eviction. Do not raise `NODE_OPTIONS` heap locally to mask this—free state via `DELETE /state` and restart the worker when needed.

Routing: [packages/multiplayer-framework/src/worker/index.ts](../../packages/multiplayer-framework/src/worker/index.ts). Operational notes: [CLAUDE.md](../../CLAUDE.md).
