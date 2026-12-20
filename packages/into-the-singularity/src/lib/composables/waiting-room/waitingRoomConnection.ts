import type { GameWebSocketClient } from '#lib/client/websocket/GameWebSocketClient.js';

export interface WaitingRoomConnectionCallbacks {
    onGameStarted: () => void;
    onGameUpdate: (payload: unknown) => void;
    onPlayerJoined: (payload: unknown) => void;
    onPlayerLeft: () => void;
    onConnected: () => void;
    onDisconnected: () => void;
    onError: (message: string) => void;
}

export function registerWaitingRoomConnectionHandlers(
    client: GameWebSocketClient,
    callbacks: WaitingRoomConnectionCallbacks
): void {
    client.onGameStarted(callbacks.onGameStarted);
    client.onGameUpdate(callbacks.onGameUpdate);
    client.onPlayerJoined(callbacks.onPlayerJoined);
    client.on('playerLeft', callbacks.onPlayerLeft);
    client.onConnected(callbacks.onConnected);
    client.onDisconnected(callbacks.onDisconnected);
    client.onError(callbacks.onError);
}
