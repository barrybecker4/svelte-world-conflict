import { GameWebSocketClient } from '$lib/client/websocket/GameWebSocketClient';
import type { GameStateData } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';

export type GameUpdateCallback = (gameStateData: GameStateData) => void;

const TICK_POLL_MS = 1000;

export function useGameConnection() {
    let wsClient: GameWebSocketClient | null = null;
    let tickInterval: ReturnType<typeof setInterval> | null = null;
    let visibilityHandler: (() => void) | null = null;
    let connectedGameId: string | null = null;
    let connectedOnGameUpdate: GameUpdateCallback | null = null;

    function stopTickPolling(): void {
        if (tickInterval) {
            clearInterval(tickInterval);
            tickInterval = null;
        }
    }

    function startTickPolling(gameId: string, onGameUpdate: GameUpdateCallback): void {
        if (tickInterval) return;
        if (typeof document !== 'undefined' && document.hidden) return;
        tickInterval = setInterval(async () => {
            try {
                const response = await fetch(`/api/game/${gameId}/tick`, { method: 'POST' });
                const result = (await response.json()) as { gameState?: GameStateData };
                if (result?.gameState) {
                    onGameUpdate(result.gameState);
                }
            } catch {
                // Silently fail - server may not be processing ticks yet
            }
        }, TICK_POLL_MS);
    }

    async function connect(
        gameId: string,
        playerId: string | undefined,
        onGameUpdate: GameUpdateCallback
    ): Promise<void> {
        if (typeof window === 'undefined') return;

        wsClient = new GameWebSocketClient(playerId);
        connectedGameId = gameId;
        connectedOnGameUpdate = onGameUpdate;

        wsClient.onGameUpdate((data: GameStateData) => {
            if (data) onGameUpdate(data);
        });

        wsClient.onConnected(() => {
            logger.info('[useGameConnection] WebSocket connected');
        });

        wsClient.onDisconnected(() => {
            logger.warn('[useGameConnection] WebSocket disconnected');
        });

        wsClient.onError((error) => {
            logger.error('[useGameConnection] WebSocket error:', error);
        });

        if (visibilityHandler) {
            document.removeEventListener('visibilitychange', visibilityHandler);
        }
        visibilityHandler = () => {
            if (document.hidden) {
                stopTickPolling();
            } else if (connectedGameId && connectedOnGameUpdate) {
                startTickPolling(connectedGameId, connectedOnGameUpdate);
            }
        };
        document.addEventListener('visibilitychange', visibilityHandler);

        startTickPolling(gameId, onGameUpdate);

        wsClient.connect(gameId).then(() => {
            logger.info(`[useGameConnection] WebSocket connected to game ${gameId}`);
        }).catch((err) => {
            logger.warn(`[useGameConnection] WebSocket connect failed (tick polling will continue):`, err);
        });
    }

    function disconnect(): void {
        if (visibilityHandler && typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', visibilityHandler);
            visibilityHandler = null;
        }
        connectedGameId = null;
        connectedOnGameUpdate = null;
        stopTickPolling();
        if (wsClient) {
            wsClient.disconnect();
            wsClient = null;
        }
    }

    return { connect, disconnect };
}
