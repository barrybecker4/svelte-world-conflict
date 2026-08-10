import type { WebSocketConfig } from 'multiplayer-framework/shared';

const env = import.meta.env ?? {};

/** Shared multiplayer worker: lobby WebSocket notifications */
export const WEBSOCKET_CONFIG: WebSocketConfig = {
    workerUrl: env.VITE_WEBSOCKET_WORKER_URL ?? 'https://multiplayer-games-websocket.barrybecker4.workers.dev',
    localHost: env.VITE_WEBSOCKET_LOCAL_HOST ?? 'localhost:8787'
};

/** Web Hockey room worker: realtime input + authoritative ticks during ACTIVE play */
export const ROOM_WORKER_CONFIG: WebSocketConfig = {
    workerUrl: env.VITE_WEB_HOCKEY_ROOM_URL ?? 'https://web-hockey-room.barrybecker4.workers.dev',
    localHost: env.VITE_WEB_HOCKEY_ROOM_LOCAL_HOST ?? 'localhost:8795'
};
