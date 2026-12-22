# Ethics Check

Multiplayer moral-dilemma party game (3–12 players) built with SvelteKit and the [multiplayer-framework](../multiplayer-framework). Players ask dilemmas aiming to match a secret Reply, with timed written challenges and jury votes.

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

## Tests

```bash
npm test -w ethics-check
npm run test:e2e:smoke -w ethics-check
```

License: AGPL-3.0-only
