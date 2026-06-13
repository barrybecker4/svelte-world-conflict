import type { WebSocketConfig } from 'multiplayer-framework/shared';

/** Shared multiplayer worker: lobby WebSocket notifications */
export const WEBSOCKET_CONFIG: WebSocketConfig = {
    workerUrl:
        import.meta.env.VITE_WEBSOCKET_WORKER_URL ?? 'https://multiplayer-games-websocket.barrybecker4.workers.dev',
    localHost: import.meta.env.VITE_WEBSOCKET_LOCAL_HOST ?? 'localhost:8787'
};

/** Tank Battle room worker: realtime input + authoritative ticks during ACTIVE play */
export const ROOM_WORKER_CONFIG: WebSocketConfig = {
    workerUrl: import.meta.env.VITE_TANK_BATTLE_ROOM_URL ?? 'https://tank-battle-room.barrybecker4.workers.dev',
    localHost: import.meta.env.VITE_TANK_BATTLE_ROOM_LOCAL_HOST ?? 'localhost:8789'
};
