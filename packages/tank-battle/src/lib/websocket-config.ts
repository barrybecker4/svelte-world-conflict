import type { WebSocketConfig } from 'multiplayer-framework/shared';

const env = import.meta.env ?? {};

export const WEBSOCKET_CONFIG: WebSocketConfig = {
    workerUrl:
        env.VITE_WEBSOCKET_WORKER_URL ?? 'https://multiplayer-games-websocket.barrybecker4.workers.dev',
    localHost: env.VITE_WEBSOCKET_LOCAL_HOST ?? 'localhost:8787'
};
