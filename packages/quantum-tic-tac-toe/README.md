# Quantum tic-tac-toe

Two-player [quantum tic-tac-toe](https://en.wikipedia.org/wiki/Quantum_tic-tac-toe) (Goff ruleset) using SvelteKit and the [multiplayer-framework](../multiplayer-framework): KV storage, WebSocket notify, lobby, and waiting room — same structure as [tic-tac-toe](../tic-tac-toe).

## Develop

```bash
# from repo root — install once
npm install

# worker (required for realtime lobby / updates)
npm run dev:websocket

# game (port 5175)
npm run dev -w quantum-tic-tac-toe
```

Optional KV locally:

```bash
npm run dev:wrangler -w quantum-tic-tac-toe
```

## Build / deploy

```bash
npm run build -w quantum-tic-tac-toe
cd packages/quantum-tic-tac-toe && wrangler pages deploy dist
```

Create a KV namespace for `QUANTUM_TTT_KV` in Cloudflare and set the production id in `wrangler.toml` (replace `replace-with-production-kv-id`).

## Test

```bash
npm run test -w quantum-tic-tac-toe
```
