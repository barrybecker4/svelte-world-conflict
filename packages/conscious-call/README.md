# Conscious Call

Multiplayer moral-dilemma party game (3–12 players) built with SvelteKit and the [multiplayer-framework](../multiplayer-framework). Players ask dilemmas aiming to match a secret Reply, with timed written challenges and jury votes.

## Running locally

1. Start the WebSocket worker:
    ```bash
    npm run dev:websocket
    ```
2. In another terminal:
    ```bash
    npm run dev:wrangler -w conscious-call
    ```
3. Open http://localhost:5195

## Tests

```bash
npm test -w conscious-call
npm run test:e2e:smoke -w conscious-call
```

License: AGPL-3.0-only
