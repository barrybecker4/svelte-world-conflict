import { GameWebSocketClient } from '$lib/client/websocket/GameWebSocketClient';
import { logger } from 'multiplayer-framework/shared';
import {
    registerGameEndHandler,
    registerGameUpdateHandler,
    registerActionSyncHandlers,
    type ActionSyncStateCallback
} from '$lib/composables/connection/gameConnectionHandlers';
import type { SingularitySyncClient } from '$lib/client/sync/SingularitySyncClient';
import {
    type GameEndCallback,
    type GameUpdateCallback,
    fetchGameStateForResync
} from '$lib/composables/connection/gameConnectionTypes';

export type { GameEndCallback, GameUpdateCallback, ActionSyncStateCallback };

export function useGameConnection() {
    let webSocketClient: GameWebSocketClient | null = null;
    let connectedGameId: string | null = null;
    let connectedOnGameUpdate: GameUpdateCallback | null = null;
    let connectedOnGameEnd: GameEndCallback | undefined;
    let connectedSyncClient: SingularitySyncClient | null = null;

    async function resyncFromServer(): Promise<void> {
        if (connectedGameId == null || connectedSyncClient == null || connectedOnGameUpdate == null) return;
        await connectedSyncClient.resyncFromRoom(async () => {
            const loaded = await fetchGameStateForResync(connectedGameId!);
            if (!loaded?.gameState) return null;
            return {
                gameState: loaded.gameState,
                actionSeq: loaded.actionSeq ?? loaded.gameState.actionSeq
            };
        }, connectedGameId);
        const state = connectedSyncClient.getSnapshot().state;
        if (state) {
            connectedOnGameUpdate(state);
        }
    }

    function connect(
        gameId: string,
        playerId: string | undefined,
        onGameUpdate: GameUpdateCallback,
        onGameEnd?: GameEndCallback,
        syncClient?: SingularitySyncClient,
        onActionSyncStateChange?: ActionSyncStateCallback
    ): Promise<void> {
        if (typeof window === 'undefined') return Promise.resolve();
        disconnect();

        webSocketClient = new GameWebSocketClient(playerId);
        connectedGameId = gameId;
        connectedOnGameUpdate = onGameUpdate;
        connectedOnGameEnd = onGameEnd;
        connectedSyncClient = syncClient ?? null;

        registerGameEndHandler(webSocketClient, onGameEnd);
        registerGameUpdateHandler(webSocketClient, onGameUpdate);

        if (syncClient && onActionSyncStateChange) {
            registerActionSyncHandlers(
                webSocketClient,
                syncClient,
                onActionSyncStateChange,
                () => {
                    logger.debug('[useGameConnection] Seq gap detected — resyncing state');
                    void resyncFromServer();
                }
            );
        }

        webSocketClient.onError(error => {
            logger.error('[useGameConnection] WebSocket error:', error);
        });

        const connectPromise = webSocketClient.connect(gameId);
        connectPromise.catch(error => {
            logger.error('[useGameConnection] WebSocket connect failed:', error);
            throw error;
        });
        return connectPromise;
    }

    async function requestImmediateRefresh(): Promise<void> {
        await resyncFromServer();
    }

    function disconnect(): void {
        connectedGameId = null;
        connectedOnGameUpdate = null;
        connectedOnGameEnd = undefined;
        connectedSyncClient = null;
        if (webSocketClient != null) {
            webSocketClient.disconnect();
            webSocketClient = null;
        }
    }

    return { connect, disconnect, requestImmediateRefresh };
}
