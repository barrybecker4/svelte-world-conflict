/**
 * Composable for managing game WebSocket connection with action-sync (ADR 0009).
 * Handles `gameAction` and `gameSnapshot` messages via `SingularitySyncClient`.
 * Ignores legacy `gameUpdate` for ACTIVE games.
 */

import { WebSocketClient } from 'multiplayer-framework/client';
import { logger } from 'multiplayer-framework/shared';
import type { GameStateData } from '$lib/game/types';
import type { SingularityGameActionMessage, SingularityGameSnapshotMessage } from '$lib/client/websocket/GameWebSocketClient';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import { SingularitySyncClient } from '$lib/client/sync/SingularitySyncClient';
import { processActionPresentation } from '$lib/client/sync/processActionPresentation';
import type { GameEndRecord } from '$lib/composables/gameConnectionTickPolling';
import {
    extractRecordFromUnknown
} from '$lib/composables/gameConnectionTickPolling';

export interface UseGameWebSocketCallbacks {
    onConnectionRestored?: () => void;
    onGap?: () => void | Promise<void>;
    onGameActionApplied?: (
        result: 'ok' | 'duplicate' | 'stale' | 'gap' | 'no_state',
        state: GameStateData | null
    ) => void;
    onGameSnapshotApplied?: (state: GameStateData) => void;
    onGameEnded?: (record: GameEndRecord) => void;
    stopPolling?: () => void;
}

export interface UseGameWebSocketReturn {
    setupWebSocket: (gameId: string, playerId: string) => Promise<void>;
    disconnect: () => void;
}

export function useGameWebSocket(
    syncClient: SingularitySyncClient,
    callbacks: UseGameWebSocketCallbacks = {}
): UseGameWebSocketReturn {
    let wsClient: WebSocketClient<GameStateData> | null = null;
    let connectionUnsubscribe: (() => void) | null = null;

    const setupWebSocket = async (gameId: string, playerId: string): Promise<void> => {
        if (typeof window === 'undefined') return;

        try {
            if (!gameId || !playerId) {
                logger.warn('[useGameWebSocket] Missing gameId or playerId, skipping WebSocket setup');
                return;
            }

            wsClient = new WebSocketClient<GameStateData>(WEBSOCKET_CONFIG, playerId);

            wsClient.on('gameAction', async (msg: SingularityGameActionMessage) => {
                const result = syncClient.applyAction(msg.seq, msg.action, msg.lastUpdateAt);
                processActionPresentation(msg.action);
                callbacks.onGameActionApplied?.(result, syncClient.getSnapshot().state);

                if (result === 'gap' || result === 'no_state') {
                    await callbacks.onGap?.();
                }
            });

            wsClient.on('gameSnapshot', async (msg: SingularityGameSnapshotMessage) => {
                if (!msg.gameState) return;
                syncClient.applySnapshot(msg.gameState, msg.seq, msg.lastUpdateAt);
                callbacks.onGameSnapshotApplied?.(msg.gameState);
            });

            // Ignore legacy gameUpdate for ACTIVE games; accept for PENDING/COMPLETED
            wsClient.onGameUpdate((updatedState) => {
                if (!updatedState) return;
                if ((updatedState as { status?: string }).status === 'ACTIVE') {
                    logger.debug('[useGameWebSocket] Ignoring legacy gameUpdate for ACTIVE game');
                    return;
                }
                syncClient.applySnapshot(updatedState, updatedState.actionSeq ?? 0);
            });

            wsClient.onGameEnded((payload: unknown) => {
                const record = extractRecordFromUnknown(payload);
                if (!record) return;
                callbacks.onGameEnded?.(record);
                if (record.status === 'COMPLETED') {
                    callbacks.stopPolling?.();
                }
            });

            wsClient.onError(err => {
                logger.warn('[useGameWebSocket] WebSocket error:', err);
            });

            let hasSeenDisconnect = false;
            connectionUnsubscribe = wsClient.onConnectionChange(connected => {
                if (!connected) {
                    hasSeenDisconnect = true;
                } else if (hasSeenDisconnect) {
                    hasSeenDisconnect = false;
                    callbacks.onConnectionRestored?.();
                }
            });

            await wsClient.connect(gameId);
            logger.debug('[useGameWebSocket] WebSocket setup complete');
        } catch (error) {
            logger.warn('[useGameWebSocket] WebSocket setup failed (tick polling will continue):', error);
        }
    };

    const disconnect = (): void => {
        connectionUnsubscribe?.();
        connectionUnsubscribe = null;
        if (wsClient) {
            wsClient.disconnect();
            wsClient = null;
        }
    };

    return { setupWebSocket, disconnect };
}
