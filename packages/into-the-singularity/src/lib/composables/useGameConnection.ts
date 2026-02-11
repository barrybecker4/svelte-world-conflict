import { GameWebSocketClient } from '$lib/client/websocket/GameWebSocketClient';
import type { GameStateData } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';

export type GameUpdateCallback = (gameStateData: GameStateData) => void;

export function useGameConnection() {
    let wsClient: GameWebSocketClient | null = null;
    let tickInterval: ReturnType<typeof setInterval> | null = null;

    async function connect(
        gameId: string,
        playerId: string | undefined,
        onGameUpdate: GameUpdateCallback
    ): Promise<void> {
        if (typeof window === 'undefined') return;

        wsClient = new GameWebSocketClient(playerId);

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
        }, 1000);

        wsClient.connect(gameId).then(() => {
            logger.info(`[useGameConnection] WebSocket connected to game ${gameId}`);
        }).catch((err) => {
            logger.warn(`[useGameConnection] WebSocket connect failed (tick polling will continue):`, err);
        });
    }

    function disconnect(): void {
        if (tickInterval) {
            clearInterval(tickInterval);
            tickInterval = null;
        }
        if (wsClient) {
            wsClient.disconnect();
            wsClient = null;
        }
    }

    return { connect, disconnect };
}
