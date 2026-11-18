# Code Cracker

One **Master** locks a secret pattern; **Guessers** race to crack it on private boards (humans and/or AI).

## Dev

```bash
# Terminal 1 — shared WebSocket worker
npm run dev:websocket

# Terminal 2 — Code Cracker (Vite + KV)
npm run dev:wrangler -w code-cracker
```

App: http://localhost:5193

## Scripts

- `npm run test -w code-cracker` — unit tests
- `npm run test:e2e:smoke -w code-cracker` — Playwright smoke
- `npm run check -w code-cracker` — typecheck

Domain language: [CONTEXT.md](./CONTEXT.md).
