# Web Hockey

Fast multiplayer puck table for 2–6 players (human or AI).

## Dev

```bash
# From repo root (starts shared WS + Vite 5188 + room worker 8795)
npm run dev -w web-hockey
```

Solo / 1-human+AI uses `playMode: local` (browser sim). Two or more humans use the Tick Room DO at 30 Hz.

## Deploy

```bash
# Room worker first (required before Pages service binding works)
npm run deploy:web-hockey-room

# Or full CLI deploy (room + Pages upload):
npm run deploy -w web-hockey
```

For automatic deploys, connect a Git-backed Cloudflare Pages project — see [DEPLOYMENT.md](../../DEPLOYMENT.md) Step 1j.

## Configure

- Table size 2–6 (rectangle / hex / square / pentagon / hex)
- First to 3 / 5 / 7 / 9 / 11
- Fill every seat with Human or AI before create/start

See [CONTEXT.md](./CONTEXT.md).
