import type { WebSocketConfig } from 'multiplayer-framework/shared';

/** Multiplayer framework worker: game state DO + lobby WebSocket notifications */
export const WEBSOCKET_CONFIG: WebSocketConfig = {
    workerUrl: 'https://multiplayer-games-websocket.barrybecker4.workers.dev',
    localHost: 'localhost:8787'
};

/** D&D session worker: AI DM WebSocket, resume, in-game notify */
export const SESSION_WORKER_CONFIG: WebSocketConfig = {
    workerUrl: 'https://dungeons-and-dragons-session.workers.dev',
    localHost: 'localhost:8788'
};
