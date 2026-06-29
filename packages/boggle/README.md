# Boggle

Multiplayer word search on a shared 4×4 Boggle board. Up to 12 human players, configurable 1–10 minute rounds, standard Hasbro dice, and automatic scoring.

## Development

Requires the WebSocket worker:

```bash
npm run dev:websocket   # from repo root (port 8787)
npm run dev -w boggle   # port 5181
```

With KV bindings:

```bash
npm run dev:wrangler -w boggle
```

## Tests

```bash
npm test -w boggle
npm run test:e2e:smoke -w boggle
```

## Architecture

Follows the same multiplayer pattern as [fermi-showdown](../fermi-showdown): SvelteKit Pages API + KV (lobby) + Durable Object game state + WebSocket notify.

Domain language: [CONTEXT.md](./CONTEXT.md).
