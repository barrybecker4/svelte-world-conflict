/**
 * Composable for managing game WebSocket connection (action-sync)
 */
import { WebSocketClient } from 'multiplayer-framework/client';
import { logger } from 'multiplayer-framework/shared';
import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
import type { GalactopolyGameActionMessage, GalactopolyGameSnapshotMessage } from '$lib/client/websocket/GameWebSocketClient';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import { normalizeGameState } from '$lib/client/gameController/GameApiClient';
import { GalactopolySyncClient } from '$lib/client/sync/GalactopolySyncClient';
import { processActionPresentation } from '$lib/client/sync/processActionPresentation';

export interface UseGameWebSocketCallbacks {
    onConnectionRestored?: () => void;
    onGap?: () => void | Promise<void>;
    onGameActionApplied?: (
        result: 'ok' | 'duplicate' | 'stale' | 'gap' | 'no_state',
        action: GalactopolyGameActionMessage['action'],
        state: GalactopolyGameStateData | null
    ) => void;
}

export interface UseGameWebSocketReturn {
    setupWebSocket: () => Promise<void>;
    disconnect: () => void;
}

function createWebSocketClient(playerId: string): WebSocketClient<GalactopolyGameStateData> {
    return new WebSocketClient<GalactopolyGameStateData>(WEBSOCKET_CONFIG, playerId);
}

export function useGameWebSocket(
    getGameId: () => string,
    getPlayerId: () => string,
    syncClient: GalactopolySyncClient,
    callbacks: UseGameWebSocketCallbacks = {}
): UseGameWebSocketReturn {
    let wsClient: WebSocketClient<GalactopolyGameStateData> | null = null;
    let connectionUnsubscribe: (() => void) | null = null;

    const setupWebSocket = async (): Promise<void> => {
        if (typeof window === 'undefined') return;

        try {
            const gameId = getGameId();
            const playerId = getPlayerId();

            if (!gameId || !playerId) {
                logger.warn('[useGameWebSocket] Missing gameId or playerId, skipping WebSocket setup');
                return;
            }

            wsClient = createWebSocketClient(playerId);

            wsClient.on('gameAction', async (msg: GalactopolyGameActionMessage) => {
                const result = syncClient.applyAction(msg.seq, msg.action, msg.lastUpdateAt);
                callbacks.onGameActionApplied?.(result, msg.action, syncClient.getSnapshot().state);

                if (result === 'duplicate' && msg.action) {
                    processActionPresentation(msg.action);
                } else if (result === 'stale') {
                    if (msg.action) {
                        processActionPresentation(msg.action);
                    }
                    await callbacks.onGap?.();
                } else if (result === 'gap' || result === 'no_state') {
                    if (msg.action) {
                        processActionPresentation(msg.action);
                    }
                    await callbacks.onGap?.();
                }
            });

            wsClient.on('gameSnapshot', async (msg: GalactopolyGameSnapshotMessage) => {
                if (!msg.gameState) return;
                const normalized = normalizeGameState(msg.gameState);
                syncClient.applySnapshot(
                    normalized,
                    msg.seq,
                    msg.lastUpdateAt,
                    msg.presentation?.presentation
                );
            });

            wsClient.onGameUpdate((updatedState, message) => {
                if (!updatedState) return;
                if (updatedState.status === 'ACTIVE') {
                    logger.debug('[useGameWebSocket] Ignoring legacy gameUpdate for ACTIVE play');
                    return;
                }
                const normalized = normalizeGameState(updatedState);
                syncClient.applySnapshot(normalized, normalized.actionSeq ?? 0);
                void message;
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

            const connectPromise = wsClient.connect(gameId);
            const timeoutPromise = new Promise((_, reject) =>
                setTimeout(() => reject(new Error('WebSocket connection timeout')), 10000)
            );

            await Promise.race([connectPromise, timeoutPromise]);
            wsClient.startKeepAlive();

            logger.debug('[useGameWebSocket] WebSocket setup complete');
        } catch (error) {
            logger.warn('[useGameWebSocket] WebSocket setup failed:', error);
        }
    };

    const disconnect = (): void => {
        connectionUnsubscribe?.();
        connectionUnsubscribe = null;
        if (wsClient) {
            wsClient.disconnect();
        }
    };

    return {
        setupWebSocket,
        disconnect
    };
}
