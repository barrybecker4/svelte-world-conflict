# Snake

Multiplayer continuous-heading Snake (1–6 players, optional AI).

## Dev

```bash
# From repo root (also starts shared WebSocket worker for lobby notify)
npm run dev:full -w snake

# Or package-only (Vite + Pages/KV + room worker)
npm run dev -w snake
```

- App: http://localhost:5187
- Room worker: http://127.0.0.1:8794

## Test

```bash
npm test -w snake
npm run test:e2e:smoke -w snake
```
