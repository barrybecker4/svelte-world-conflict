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
