import { GameWebSocketClient } from '$lib/client/websocket/GameWebSocketClient';
import type { GameStateData } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';
import {
    TICK_POLL_MS,
    IDLE_SLOW_POLL_MS,
    IDLE_DELAY_MS,
    buildTickCallback,
    fetchTickPayload,
    extractRecordFromTickResult,
    extractRecordFromMessage,
    getTickIntervalFromFocus,
    isDocumentVisible,
    type GameUpdateCallback as TickGameUpdateCallback,
    type GameEndRecord
} from '$lib/composables/gameConnectionTickPolling';

export type GameUpdateCallback = (
    gameStateData: GameStateData,
    gameRecord?: GameEndRecord
) => void;

export type GameEndCallback = (record: GameEndRecord) => void;

function clearIntervalIfSet(
    intervalId: ReturnType<typeof setInterval> | null
): ReturnType<typeof setInterval> | null {
    if (!intervalId) return null;
    clearInterval(intervalId);
    return null;
}

function clearTimeoutIfSet(
    timeoutId: ReturnType<typeof setTimeout> | null
): ReturnType<typeof setTimeout> | null {
    if (!timeoutId) return null;
    clearTimeout(timeoutId);
    return null;
}

export function useGameConnection() {
    let webSocketClient: GameWebSocketClient | null = null;
    let tickIntervalId: ReturnType<typeof setInterval> | null = null;
    let visibilityHandler: (() => void) | null = null;
    let focusHandler: (() => void) | null = null;
    let blurTimeoutId: ReturnType<typeof setTimeout> | null = null;
    let connectedGameId: string | null = null;
    let connectedOnGameUpdate: TickGameUpdateCallback | null = null;

    function stopTickPolling(): void {
        tickIntervalId = clearIntervalIfSet(tickIntervalId);
        blurTimeoutId = clearTimeoutIfSet(blurTimeoutId);
    }

    function runTickPolling(
        gameId: string,
        onGameUpdate: TickGameUpdateCallback,
        intervalMilliseconds: number
): void {
        tickIntervalId = clearIntervalIfSet(tickIntervalId);
        const callback = buildTickCallback(gameId, onGameUpdate, stopTickPolling);
        tickIntervalId = setInterval(() => callback(), intervalMilliseconds);
    }

    function startTickPolling(
        gameId: string,
        onGameUpdate: TickGameUpdateCallback
    ): void {
        if (tickIntervalId != null) return;
        if (!isDocumentVisible()) return;
        const intervalMilliseconds = getTickIntervalFromFocus();
        runTickPolling(gameId, onGameUpdate, intervalMilliseconds);
    }

    function registerGameEndHandler(
        client: GameWebSocketClient,
        onGameEnd: GameEndCallback | undefined,
        stopPolling: () => void
    ): void {
        client.onGameEnded((payload: unknown) => {
            if (!payload || typeof payload !== 'object' || !('status' in payload)) return;
            const typedPayload = payload as GameEndRecord;
            const record: GameEndRecord = {
                status: typedPayload.status,
                winnerCompanyId: typedPayload.winnerCompanyId,
                winnerCompanyName: typedPayload.winnerCompanyName,
                endReason: typedPayload.endReason
            };
            onGameEnd?.(record);
            if (record.status === 'COMPLETED') stopPolling();
        });
    }

    function registerGameUpdateHandler(
        client: GameWebSocketClient,
        onGameUpdate: TickGameUpdateCallback,
        stopPolling: () => void
    ): void {
        client.onGameUpdate(
            (
                data: GameStateData,
                message?: GameEndRecord
            ) => {
                if (!data) return;
                const record = extractRecordFromMessage(message);
                onGameUpdate(data, record);
                if (record?.status === 'COMPLETED') stopPolling();
            }
        );
    }

    function registerVisibilityHandler(): void {
        if (visibilityHandler != null && typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', visibilityHandler);
        }
        visibilityHandler = () => {
            if (document.hidden) {
                stopTickPolling();
                return;
            }
            if (connectedGameId == null || connectedOnGameUpdate == null) return;
            startTickPolling(connectedGameId, connectedOnGameUpdate);
        };
        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', visibilityHandler);
        }
    }

    function registerFocusHandler(): void {
        if (focusHandler != null && typeof window !== 'undefined') {
            window.removeEventListener('focus', focusHandler);
            window.removeEventListener('blur', focusHandler);
        }
        focusHandler = () => {
            if (connectedGameId == null || connectedOnGameUpdate == null) return;
            if (document.hidden) return;
            if (document.hasFocus()) {
                blurTimeoutId = clearTimeoutIfSet(blurTimeoutId);
                runTickPolling(connectedGameId, connectedOnGameUpdate, TICK_POLL_MS);
                return;
            }
            blurTimeoutId = clearTimeoutIfSet(blurTimeoutId);
            blurTimeoutId = setTimeout(() => {
                blurTimeoutId = null;
                if (
                    connectedGameId == null ||
                    connectedOnGameUpdate == null ||
                    document.hidden ||
                    document.hasFocus()
                ) return;
                runTickPolling(connectedGameId, connectedOnGameUpdate, IDLE_SLOW_POLL_MS);
            }, IDLE_DELAY_MS);
        };
        if (typeof window !== 'undefined') {
            window.addEventListener('focus', focusHandler);
            window.addEventListener('blur', focusHandler);
        }
    }

    function connect(
        gameId: string,
        playerId: string | undefined,
        onGameUpdate: TickGameUpdateCallback,
        onGameEnd?: GameEndCallback
    ): Promise<void> {
        if (typeof window === 'undefined') return Promise.resolve();

        webSocketClient = new GameWebSocketClient(playerId);
        connectedGameId = gameId;
        connectedOnGameUpdate = onGameUpdate;

        registerGameEndHandler(webSocketClient, onGameEnd, stopTickPolling);
        registerGameUpdateHandler(webSocketClient, onGameUpdate, stopTickPolling);

        webSocketClient.onConnected(() => logger.info('[useGameConnection] WebSocket connected'));
        webSocketClient.onDisconnected(() =>
            logger.warn('[useGameConnection] WebSocket disconnected')
        );
        webSocketClient.onError((error) =>
            logger.error('[useGameConnection] WebSocket error:', error)
        );

        registerVisibilityHandler();
        registerFocusHandler();
        startTickPolling(gameId, onGameUpdate);

        const connectPromise = webSocketClient.connect(gameId);
        connectPromise.then(() => {
            logger.info(`[useGameConnection] WebSocket connected to game ${gameId}`);
        });
        connectPromise.catch((error) => {
            logger.warn(
                '[useGameConnection] WebSocket connect failed (tick polling will continue):',
                error
            );
        });
        return connectPromise;
    }

    /**
     * Fetch latest state immediately (e.g. after policy vote) so UI updates within one round-trip
     * instead of waiting for the next scheduled poll (1s or 10s when idle).
     */
    async function requestImmediateRefresh(): Promise<void> {
        if (connectedGameId == null || connectedOnGameUpdate == null) return;
        const result = await fetchTickPayload(connectedGameId);
        if (!result) return;
        if (result.status === 'COMPLETED') stopTickPolling();
        if (!result.gameState) return;
        const record = extractRecordFromTickResult(result);
        connectedOnGameUpdate(result.gameState, record);
    }

    function disconnect(): void {
        if (visibilityHandler != null && typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', visibilityHandler);
            visibilityHandler = null;
        }
        if (focusHandler != null && typeof window !== 'undefined') {
            window.removeEventListener('focus', focusHandler);
            window.removeEventListener('blur', focusHandler);
            focusHandler = null;
        }
        connectedGameId = null;
        connectedOnGameUpdate = null;
        stopTickPolling();
        if (webSocketClient != null) {
            webSocketClient.disconnect();
            webSocketClient = null;
        }
    }

    return { connect, disconnect, requestImmediateRefresh };
}
