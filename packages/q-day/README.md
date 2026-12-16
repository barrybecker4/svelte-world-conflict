# Q-Day

Toy-scale multiplayer teaching game for post-quantum **signatures** (SLH-DSA / SPHINCS+, SHRINCS, ML-DSA / Dilithium, Falcon / FN-DSA), built with SvelteKit and the [multiplayer-framework](../multiplayer-framework). Pure logic lives in `src/lib/core/`. No dedicated session worker.

## Dev

```bash
npm run dev:websocket
npm run dev:wrangler -w q-day
```

Vite **5194**, wrangler pages **6194**, shared WebSocket worker **8787**.

Solo campaign (client-only): `/campaign` and `/campaign/[level]` with `localStorage` progress. Component catalog: `/lab`. Offline solo practice: `/practice`. Honesty checklist: [HONESTY.md](./HONESTY.md).

## Build / deploy

```bash
npm run build -w q-day
npm run deploy -w q-day
```

Production `Q_DAY_KV` is already set in `wrangler.toml`. Connect a Git-backed Cloudflare Pages project named `q-day` — see [DEPLOYMENT.md](../../DEPLOYMENT.md) (Step 1b3).

## Tests

```bash
npm test -w q-day
npm run test:e2e:smoke -w q-day
npm run test:e2e:waiting-room -w q-day
npm run test:e2e -w q-day -- tests/e2e/campaign-smoke.spec.ts tests/e2e/coop-smoke.spec.ts
```
