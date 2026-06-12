import type { WebSocketConfig } from 'multiplayer-framework/shared';

export const WEBSOCKET_CONFIG: WebSocketConfig = {
    workerUrl:
        import.meta.env.VITE_WEBSOCKET_WORKER_URL ?? 'https://multiplayer-games-websocket.barrybecker4.workers.dev',
    localHost: import.meta.env.VITE_WEBSOCKET_LOCAL_HOST ?? 'localhost:8787'
};
