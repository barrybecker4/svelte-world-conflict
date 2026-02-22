import { GameWebSocketClient } from '$lib/client/websocket/GameWebSocketClient';
import type { GameStateData } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';

export type GameUpdateCallback = (
    gameStateData: GameStateData,
    gameRecord?: { status?: string; winnerCompanyId?: string; winnerCompanyName?: string; endReason?: string }
) => void;

export type GameEndCallback = (record: {
    status?: string;
    winnerCompanyId?: string;
    winnerCompanyName?: string;
    endReason?: string;
}) => void;

const TICK_POLL_MS = 1000;
/** When tab visible but unfocused for this long, slow polling to reduce worker load (e.g. tab open overnight) */
const IDLE_SLOW_POLL_MS = 10_000;
const IDLE_DELAY_MS = 2 * 60 * 1000;

export function useGameConnection() {
    let wsClient: GameWebSocketClient | null = null;
    let tickInterval: ReturnType<typeof setInterval> | null = null;
    let visibilityHandler: (() => void) | null = null;
    let focusHandler: (() => void) | null = null;
    let blurTimeout: ReturnType<typeof setTimeout> | null = null;
    let connectedGameId: string | null = null;
    let connectedOnGameUpdate: GameUpdateCallback | null = null;

    function stopTickPolling(): void {
        if (tickInterval) {
            clearInterval(tickInterval);
            tickInterval = null;
        }
        if (blurTimeout) {
            clearTimeout(blurTimeout);
            blurTimeout = null;
        }
    }

    function runTickPolling(gameId: string, onGameUpdate: GameUpdateCallback, intervalMs: number): void {
        if (tickInterval) {
            clearInterval(tickInterval);
            tickInterval = null;
        }
        tickInterval = setInterval(async () => {
            if (typeof document !== 'undefined' && document.hidden) return;
            try {
                const response = await fetch(`/api/game/${gameId}/tick`, { method: 'POST' });
                const result = (await response.json()) as {
                    gameState?: GameStateData;
                    status?: string;
                    winnerCompanyId?: string;
                    winnerCompanyName?: string;
                    endReason?: string;
                };
                if (result?.status === 'COMPLETED') {
                    stopTickPolling();
                }
                if (result?.gameState) {
                    const record =
                        result.status != null ||
                        result.winnerCompanyId != null ||
                        result.winnerCompanyName != null ||
                        result.endReason != null
                            ? {
                                  status: result.status,
                                  winnerCompanyId: result.winnerCompanyId,
                                  winnerCompanyName: result.winnerCompanyName,
                                  endReason: result.endReason
                              }
                            : undefined;
                    onGameUpdate(result.gameState, record);
                }
            } catch {
                // Silently fail - server may not be processing ticks yet
            }
        }, intervalMs);
    }

    function startTickPolling(gameId: string, onGameUpdate: GameUpdateCallback): void {
        if (tickInterval) return;
        if (typeof document !== 'undefined' && document.hidden) return;
        const intervalMs = document.hasFocus() ? TICK_POLL_MS : IDLE_SLOW_POLL_MS;
        runTickPolling(gameId, onGameUpdate, intervalMs);
    }

    async function connect(
        gameId: string,
        playerId: string | undefined,
        onGameUpdate: GameUpdateCallback,
        onGameEnd?: GameEndCallback
    ): Promise<void> {
        if (typeof window === 'undefined') return;

        wsClient = new GameWebSocketClient(playerId);
        connectedGameId = gameId;
        connectedOnGameUpdate = onGameUpdate;

        wsClient.onGameEnded((payload: unknown) => {
            if (payload && typeof payload === 'object' && 'status' in payload) {
                const p = payload as {
                    status?: string;
                    winnerCompanyId?: string;
                    winnerCompanyName?: string;
                    endReason?: string;
                };
                const record = {
                    status: p.status,
                    winnerCompanyId: p.winnerCompanyId,
                    winnerCompanyName: p.winnerCompanyName,
                    endReason: p.endReason
                };
                onGameEnd?.(record);
                if (record.status === 'COMPLETED') stopTickPolling();
            }
        });

        wsClient.onGameUpdate(
            (
                data: GameStateData,
                message?: { status?: string; winnerCompanyId?: string; winnerCompanyName?: string; endReason?: string }
            ) => {
                if (data) {
                    const record =
                        message &&
                        (message.status != null ||
                            message.winnerCompanyId != null ||
                            message.winnerCompanyName != null ||
                            message.endReason != null)
                            ? {
                                  status: message.status,
                                  winnerCompanyId: message.winnerCompanyId,
                                  winnerCompanyName: message.winnerCompanyName,
                                  endReason: message.endReason
                              }
                            : undefined;
                    onGameUpdate(data, record);
                    if (record?.status === 'COMPLETED') {
                        stopTickPolling();
                    }
                }
            }
        );

        wsClient.onConnected(() => {
            logger.info('[useGameConnection] WebSocket connected');
        });

        wsClient.onDisconnected(() => {
            logger.warn('[useGameConnection] WebSocket disconnected');
        });

        wsClient.onError(error => {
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

        if (focusHandler) {
            window.removeEventListener('focus', focusHandler);
            window.removeEventListener('blur', focusHandler);
        }
        focusHandler = () => {
            if (!connectedGameId || !connectedOnGameUpdate) return;
            if (document.hidden) return;
            if (document.hasFocus()) {
                if (blurTimeout) {
                    clearTimeout(blurTimeout);
                    blurTimeout = null;
                }
                runTickPolling(connectedGameId, connectedOnGameUpdate, TICK_POLL_MS);
            } else {
                if (blurTimeout) clearTimeout(blurTimeout);
                blurTimeout = setTimeout(() => {
                    blurTimeout = null;
                    if (connectedGameId && connectedOnGameUpdate && !document.hidden && !document.hasFocus()) {
                        runTickPolling(connectedGameId, connectedOnGameUpdate, IDLE_SLOW_POLL_MS);
                    }
                }, IDLE_DELAY_MS);
            }
        };
        window.addEventListener('focus', focusHandler);
        window.addEventListener('blur', focusHandler);

        startTickPolling(gameId, onGameUpdate);

        wsClient
            .connect(gameId)
            .then(() => {
                logger.info(`[useGameConnection] WebSocket connected to game ${gameId}`);
            })
            .catch(err => {
                logger.warn(`[useGameConnection] WebSocket connect failed (tick polling will continue):`, err);
            });
    }

    function disconnect(): void {
        if (visibilityHandler && typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', visibilityHandler);
            visibilityHandler = null;
        }
        if (focusHandler && typeof window !== 'undefined') {
            window.removeEventListener('focus', focusHandler);
            window.removeEventListener('blur', focusHandler);
            focusHandler = null;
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
