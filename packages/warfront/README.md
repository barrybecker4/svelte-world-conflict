# Warfront

Supreme Commander–inspired land RTS for 1–8 players (humans or AI). Build bases, stream mass and energy, lasso armies across a zoomable battlefield, and destroy enemy HQs. First-party authored PixiJS sprites (units, structures, FX, terrain) — no third-party game assets.

## Development

One command starts the shared lobby WebSocket worker, Vite, Pages/KV, and the room worker:

```bash
npm run dev -w warfront
# or: cd packages/warfront && npm run dev
```

- App: http://localhost:5186
- Shared lobby WebSocket worker: http://localhost:8787
- Room worker: http://127.0.0.1:8793

Lobby create/join push uses the shared worker on **8787** (`WEBSOCKET_CONFIG.localHost`). In-match traffic uses the Warfront room worker on **8793**. Do not paper over a missing 8787 with lobby HTTP polling — fix the notify path or start the worker.

The room worker auto-restarts if wrangler crashes and persists Durable Object state under `worker/.wrangler/state` so an in-progress match is not wiped. `npm run dev` still clears that state on a fresh start (`dev:clean`). Editing Svelte/UI files can still force a Vite full page reload in the browser — prefer not saving HUD/components mid-match if you want an uninterrupted session.

Optional shortcuts:

```bash
# App + room only (no lobby WebSocket on 8787) — when the shared worker is already running
npm run dev:wrangler -w warfront

# Solo / AI-only: skip the room worker (sim runs in the browser)
npm run dev:local -w warfront
```

## Architecture

- **Lobby**: shared multiplayer worker (8787)
- **In-match**: `WarfrontRoom` Durable Object at 10 Hz (8793)
- **Client**: PixiJS camera (pan/zoom/LOD), lasso selection, attack-move, control groups, minimap

See [CONTEXT.md](CONTEXT.md) for domain terms.

## Deployment

Warfront needs **two** Cloudflare Workers:

1. **Pages app** (`warfront`) — SvelteKit UI and API routes
2. **Room worker** (`warfront-room`) — Durable Object that runs the 10 Hz simulation

The Pages app talks to the room worker via a **service binding** (`WARFRONT_ROOM_SERVICE` in `wrangler.toml`). Without the room worker deployed, game creation fails with `error code: 1042` / `Script … not found`.

```bash
# From repo root — deploy room worker, then Pages (uses wrangler.toml bindings)
npm run deploy -w warfront

# Or separately:
npm run deploy:warfront-room   # room worker only
npm run deploy -w warfront     # Pages only (still runs deploy:room first)
```

For automatic deploys on git push, connect a Cloudflare Pages project to Git — see [DEPLOYMENT.md](../../DEPLOYMENT.md) (warfront section). Deploy `warfront-room` once before the first Pages build.

The shared WebSocket worker must also be running for lobby notifications:

```bash
npm run deploy:worker
```
