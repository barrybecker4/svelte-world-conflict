# Tank Battle

Real-time multiplayer tank arena for up to 6 players (human or AI). Inspired by classic arcade tank combat.

## Development

```bash
# From repo root — WebSocket worker required
npm run dev:websocket

# Tank Battle (port 5178)
npm run dev -w tank-battle

# With KV bindings
npm run dev:wrangler -w tank-battle
```

## Tests

```bash
npm run test -w tank-battle
npm run test:e2e:smoke -w tank-battle
```

## Deployment

Tank Battle needs **two** Cloudflare Workers:

1. **Pages app** (`tank-battle`) — SvelteKit UI and API routes
2. **Room worker** (`tank-battle-room`) — Durable Object that runs the 20 Hz simulation

The Pages app talks to the room worker via a **service binding** (`TANK_BATTLE_ROOM_SERVICE` in `wrangler.toml`). Without the room worker deployed, game creation fails with `error code: 1042`.

```bash
# From repo root — deploy room worker, then Pages (uses wrangler.toml bindings)
npm run deploy -w tank-battle

# Or separately:
npm run deploy:tank-battle-room   # room worker only
npm run deploy -w tank-battle     # Pages only (still runs deploy:room first)
```

The shared WebSocket worker must also be running for lobby notifications:

```bash
npm run deploy:worker
```
