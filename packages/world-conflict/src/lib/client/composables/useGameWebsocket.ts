import { GameWebSocketClient } from '#lib/client/websocket/GameWebSocketClient.js';
import type {
    WorldConflictGameActionMessage,
    WorldConflictGameSnapshotMessage
} from '#lib/client/websocket/GameWebSocketClient.js';
import { logger } from 'multiplayer-framework/shared';
import { writable, type Writable } from 'svelte/store';

export interface GameWebSocketCallbacks {
    onGameSnapshot?: (msg: WorldConflictGameSnapshotMessage) => void;
    onGameAction?: (msg: WorldConflictGameActionMessage) => void;
}

/**
 * Composable for managing WebSocket connection to a game.
 * Routes gameSnapshot and gameAction messages (action-sync).
 */
export function useGameWebSocket(gameId: string, callbacks: GameWebSocketCallbacks, playerId?: string) {
    let wsClient: GameWebSocketClient | null = null;
    let connectionUnsubscribe: (() => void) | null = null;
    const connected: Writable<boolean> = writable(false);

    async function initialize(): Promise<void> {
        if (!gameId || gameId === 'null' || gameId === 'undefined' || gameId === '') {
            throw new Error(`Invalid gameId: "${gameId}"`);
        }

        wsClient = new GameWebSocketClient(playerId);
        connectionUnsubscribe = wsClient.onConnectionChange(isConnected => connected.set(isConnected));
        wsClient.onError(error => logger.error('[WS] Error:', error));

        if (callbacks.onGameSnapshot) {
            wsClient.onGameSnapshot(callbacks.onGameSnapshot);
        }
        if (callbacks.onGameAction) {
            wsClient.onGameAction(callbacks.onGameAction);
        }

        try {
            await wsClient.connect(gameId);
        } catch (error) {
            throw new Error(
                `WebSocket connection required but failed: ${error instanceof Error ? error.message : 'Unknown error'}`
            );
        }
    }

    function cleanup(): void {
        connectionUnsubscribe?.();
        connectionUnsubscribe = null;
        wsClient?.disconnect();
        wsClient = null;
        connected.set(false);
    }

    function getConnectedStore(): Writable<boolean> {
        return connected;
    }

    function isConnected(): boolean {
        return wsClient?.isConnected() ?? false;
    }

    async function reconnect(): Promise<void> {
        if (!gameId || gameId === 'null' || gameId === 'undefined' || gameId === '') {
            throw new Error(`Invalid gameId: "${gameId}"`);
        }
        if (!wsClient) {
            throw new Error('WebSocket client not initialized');
        }
        await wsClient.connect(gameId);
    }

    return {
        initialize,
        cleanup,
        isConnected,
        getConnectedStore,
        reconnect
    };
}
