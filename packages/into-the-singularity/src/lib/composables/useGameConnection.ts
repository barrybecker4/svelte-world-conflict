import { GameWebSocketClient } from '$lib/client/websocket/GameWebSocketClient';
import { logger } from 'multiplayer-framework/shared';
import {
    TICK_POLL_MS,
    IDLE_SLOW_POLL_MS,
    IDLE_DELAY_MS,
    fetchTickPayload,
    extractRecordFromTickResult,
    getTickIntervalFromFocus,
    isDocumentVisible
} from '$lib/composables/gameConnectionTickPolling';
import { createGameConnectionPoller } from '$lib/composables/connection/gameConnectionPoller';
import {
    registerGameConnectionVisibilityHandler,
    registerGameConnectionFocusHandler
} from '$lib/composables/connection/gameConnectionBrowser';
import {
    registerGameEndHandler,
    registerGameUpdateHandler,
    type GameUpdateCallback as TickGameUpdateCallback,
    type GameEndCallback
} from '$lib/composables/connection/gameConnectionHandlers';

export type { GameEndCallback, TickGameUpdateCallback as GameUpdateCallback };

export function useGameConnection() {
    let webSocketClient: GameWebSocketClient | null = null;
    let connectedGameId: string | null = null;
    let connectedOnGameUpdate: TickGameUpdateCallback | null = null;
    let stopVisibilityHandler = () => {};
    let stopFocusHandler = () => {};

    function createTickPoller() {
        return createGameConnectionPoller(async () => {
            if (connectedGameId == null || connectedOnGameUpdate == null) return;

            const result = await fetchTickPayload(connectedGameId);
            if (!result) return;
            if (result.status === 'COMPLETED') stopTickPolling();
            if (!result.gameState) return;

            const record = extractRecordFromTickResult(result);
            connectedOnGameUpdate(result.gameState, record);
        });
    }

    let poller = createTickPoller();

    function stopTickPolling(): void {
        poller.stop();
    }

    function hasConnectedGame(): boolean {
        return connectedGameId != null && connectedOnGameUpdate != null;
    }

    function startTickPolling(): void {
        if (!hasConnectedGame()) return;
        if (!isDocumentVisible()) return;

        poller.start(getTickIntervalFromFocus());
    }

    function startFocusedTickPolling(): void {
        if (!hasConnectedGame()) return;
        if (!isDocumentVisible()) return;
        poller.start(TICK_POLL_MS);
    }

    function startIdleTickPolling(): void {
        if (!hasConnectedGame()) return;
        if (!isDocumentVisible()) return;
        poller.start(IDLE_SLOW_POLL_MS);
    }

    function stopBrowserHandlers(): void {
        stopVisibilityHandler();
        stopFocusHandler();
        stopVisibilityHandler = () => {};
        stopFocusHandler = () => {};
    }

    function registerBrowserHandlers(): void {
        stopBrowserHandlers();
        stopVisibilityHandler = registerGameConnectionVisibilityHandler({
            onHidden: stopTickPolling,
            onVisible: startTickPolling
        });
        stopFocusHandler = registerGameConnectionFocusHandler({
            onFocused: startFocusedTickPolling,
            onIdleBlur: startIdleTickPolling,
            idleDelayMilliseconds: IDLE_DELAY_MS
        });
    }

    function connect(
        gameId: string,
        playerId: string | undefined,
        onGameUpdate: TickGameUpdateCallback,
        onGameEnd?: GameEndCallback
    ): Promise<void> {
        if (typeof window === 'undefined') return Promise.resolve();
        disconnect();

        webSocketClient = new GameWebSocketClient(playerId);
        connectedGameId = gameId;
        connectedOnGameUpdate = onGameUpdate;

        registerGameEndHandler(webSocketClient, onGameEnd, stopTickPolling);
        registerGameUpdateHandler(webSocketClient, onGameUpdate, stopTickPolling);

        webSocketClient.onError((error) => {
            logger.error('[useGameConnection] WebSocket error:', error);
        });

        registerBrowserHandlers();
        startTickPolling();

        const connectPromise = webSocketClient.connect(gameId);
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
        if (!hasConnectedGame()) return;
        await poller.refreshNow();
    }

    function disconnect(): void {
        stopBrowserHandlers();
        connectedGameId = null;
        connectedOnGameUpdate = null;
        stopTickPolling();
        if (webSocketClient != null) {
            webSocketClient.disconnect();
            webSocketClient = null;
        }
        poller = createTickPoller();
    }

    return { connect, disconnect, requestImmediateRefresh };
}
