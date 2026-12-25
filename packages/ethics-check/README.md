# Ethics Check

Multiplayer moral-dilemma party game (2–12 players) built with SvelteKit and the [multiplayer-framework](../multiplayer-framework). Players ask dilemmas aiming to match a secret Reply, with timed written challenges. Tables of 3+ humans use jury votes (tied tallies broken by the rule-based AI judge); whenever exactly two humans remain (including after a mid-match leave) that judge decides every Challenge verdict. Leaving with only one human left ends the match.

## Running locally

1. Start the WebSocket worker:
    ```bash
    npm run dev:websocket
    ```
2. In another terminal:
    ```bash
    npm run dev:wrangler -w ethics-check
    ```
3. Open http://localhost:5195

## Build / deploy

```bash
npm run build -w ethics-check
npm run deploy -w ethics-check
```

Production `ETHICS_CHECK_KV` is already set in `wrangler.toml`. Connect a Git-backed Cloudflare Pages project named `ethics-check` — see [DEPLOYMENT.md](../../DEPLOYMENT.md) (Step 1b4).

## Tests

```bash
npm test -w ethics-check
npm run test:e2e:smoke -w ethics-check
```

License: AGPL-3.0-only
