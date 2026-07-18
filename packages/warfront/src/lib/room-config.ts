import type { WebSocketConfig } from 'multiplayer-framework/shared';

const env = import.meta.env ?? {};

/** Shared multiplayer worker: lobby WebSocket notifications */
export const WEBSOCKET_CONFIG: WebSocketConfig = {
    workerUrl: env.VITE_WEBSOCKET_WORKER_URL ?? 'https://multiplayer-games-websocket.barrybecker4.workers.dev',
    localHost: env.VITE_WEBSOCKET_LOCAL_HOST ?? 'localhost:8787'
};

/** Warfront room worker: realtime input + authoritative ticks during ACTIVE play */
export const ROOM_WORKER_CONFIG: WebSocketConfig = {
    workerUrl: env.VITE_WARFRONT_ROOM_URL ?? 'https://warfront-room.barrybecker4.workers.dev',
    localHost: env.VITE_WARFRONT_ROOM_LOCAL_HOST ?? 'localhost:8793'
};
