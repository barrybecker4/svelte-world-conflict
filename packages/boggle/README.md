# Word Shake

Multiplayer word search on a shared 4×4 letter grid. Up to 12 human players, configurable 1–10 minute rounds, standard commercial letter-dice layout, and automatic scoring.

Word Shake is an unofficial fan implementation inspired by the Hasbro Boggle boxed word game. Boggle is a trademark of Hasbro, Inc. Word Shake is not affiliated with, sponsored by, or endorsed by Hasbro.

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

Legal notices: [static/ATTRIBUTION.md](./static/ATTRIBUTION.md).
