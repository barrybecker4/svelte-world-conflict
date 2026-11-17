# Masterbrain

Multiplayer Mastermind: one **Master** locks a secret pattern; **Guessers** race to crack it on private boards (humans and/or AI).

## Dev

```bash
# Terminal 1 — shared WebSocket worker
npm run dev:websocket

# Terminal 2 — Masterbrain (Vite + KV)
npm run dev:wrangler -w masterbrain
```

App: http://localhost:5193

## Scripts

- `npm run test -w masterbrain` — unit tests
- `npm run test:e2e:smoke -w masterbrain` — Playwright smoke
- `npm run check -w masterbrain` — typecheck

Domain language: [CONTEXT.md](./CONTEXT.md).
