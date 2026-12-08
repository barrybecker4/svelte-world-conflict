# Q-Day

Toy-scale multiplayer teaching game for post-quantum **signatures** (SLH-DSA, SHRINCS, ML-DSA, Falcon), built with SvelteKit and the [multiplayer-framework](../multiplayer-framework). Pure logic lives in `src/lib/core/`. No dedicated session worker.

## Dev

```bash
npm run dev:websocket
npm run dev:wrangler -w q-day
```

Vite **5194**, wrangler pages **6194**, shared WebSocket worker **8787**.

## Build / deploy

```bash
npm run build -w q-day
npm run deploy -w q-day
```

Create a Cloudflare KV namespace for `Q_DAY_KV` and paste its id into `wrangler.toml` under `[env.production]` / `[env.preview]` before production deploy.

## Tests

```bash
npm test -w q-day
npm run test:e2e:smoke -w q-day
```
