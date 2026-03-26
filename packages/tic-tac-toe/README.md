# Tic-Tac-Toe

Minimal two-player tic-tac-toe built with SvelteKit and the [multiplayer-framework](../multiplayer-framework). This package is intended as a **template** for adding new multiplayer games: it uses the same patterns as the other games (KV storage, WebSocket notify, lobby, waiting room) with very little game-specific code.

## Running locally

1. Start the WebSocket worker (required for real-time updates):
    ```bash
    npm run dev:websocket
    ```
2. In another terminal, run the app:
    ```bash
    npm run dev -w tic-tac-toe
    ```
3. Open the app (default port 5173; if that port is in use, Vite will use the next available port).

## Deploying

1. Deploy the WebSocket worker first: `npm run deploy:worker`
2. Build and deploy the game:
    ```bash
    npm run build -w tic-tac-toe
    cd packages/tic-tac-toe && wrangler pages deploy dist
    ```
    Configure the KV namespace for `TIC_TAC_TOE_KV` in the Cloudflare dashboard and in `wrangler.toml` for production.

## Using as a template

- **Game surface**: State and rules live in `src/lib/game/types.ts` and `src/lib/game/logic.ts`. A single action (place) is handled by `POST /api/game/[gameId]/place`.
- **Server**: `KVStorage` and `GameStorage` wrap the framework’s `KVStorageAdapter`; `WebSocketNotifier` sends game and lobby updates to the worker.
- **Client**: `GameApiClient` calls the SvelteKit API; the game page uses `WebSocketClient<TTTState>` from the framework for live updates.

License: AGPL-3.0-only
