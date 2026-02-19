/**
 * WebSocket configuration for Galactic Conflict
 * Uses the multiplayer-framework's shared utilities
 */

import type { WebSocketConfig } from 'multiplayer-framework/shared';

export const WEBSOCKET_CONFIG: WebSocketConfig = {
    // Production websocket worker (can be overridden via env for staging/prod)
    workerUrl:
        import.meta.env.VITE_WEBSOCKET_WORKER_URL ?? 'https://multiplayer-games-websocket.barrybecker4.workers.dev',

    // Local websocket worker host (wrangler dev). When the app runs on localhost,
    // the multiplayer-framework will use this instead of the production workerUrl.
    // This prevents the "silent mismatch" where local game state updates never arrive.
    localHost: import.meta.env.VITE_WEBSOCKET_LOCAL_HOST ?? 'localhost:8787'
};
