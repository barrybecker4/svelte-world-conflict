import { GameWebSocketClient } from '$lib/client/websocket/GameWebSocketClient';
import { logger } from 'multiplayer-framework/shared';
import {
    TICK_POLL_MS,
    IDLE_SLOW_POLL_MS,
    IDLE_DELAY_MS,
    runTickPoll,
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
    registerActionSyncHandlers,
    type GameUpdateCallback as TickGameUpdateCallback,
    type GameEndCallback,
    type ActionSyncStateCallback
} from '$lib/composables/connection/gameConnectionHandlers';
import type { SingularitySyncClient } from '$lib/client/sync/SingularitySyncClient';

export type { GameEndCallback, TickGameUpdateCallback as GameUpdateCallback, ActionSyncStateCallback };

export function useGameConnection() {
    let webSocketClient: GameWebSocketClient | null = null;
    let connectedGameId: string | null = null;
    let connectedOnGameUpdate: TickGameUpdateCallback | null = null;
    let connectedOnGameEnd: GameEndCallback | undefined;
    let stopVisibilityHandler = () => {};
    let stopFocusHandler = () => {};

    function createTickPoller() {
        return createGameConnectionPoller(async () => {
            if (connectedGameId == null || connectedOnGameUpdate == null) return;
            await runTickPoll(connectedGameId, {
                onGameUpdate: connectedOnGameUpdate,
                stopPolling: stopTickPolling,
                onGameEnd: connectedOnGameEnd
            });
        });
    }

    let poller = createTickPoller();

    function stopTickPolling(): void {
        poller.stop();
    }

    function hasConnectedGame(): boolean {
        return connectedGameId != null && connectedOnGameUpdate != null;
    }

    function startTickPollingAt(intervalMilliseconds: number): void {
        if (!hasConnectedGame()) return;
        if (!isDocumentVisible()) return;
        poller.start(intervalMilliseconds);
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
            onVisible: () => startTickPollingAt(getTickIntervalFromFocus())
        });
        stopFocusHandler = registerGameConnectionFocusHandler({
            onFocused: () => startTickPollingAt(TICK_POLL_MS),
            onIdleBlur: () => startTickPollingAt(IDLE_SLOW_POLL_MS),
            idleDelayMilliseconds: IDLE_DELAY_MS
        });
    }

    function connect(
        gameId: string,
        playerId: string | undefined,
        onGameUpdate: TickGameUpdateCallback,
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

        registerGameEndHandler(webSocketClient, onGameEnd, stopTickPolling);
        registerGameUpdateHandler(webSocketClient, onGameUpdate, stopTickPolling);

        // Register action-sync handlers if a sync client is provided (ADR 0009)
        if (syncClient && onActionSyncStateChange) {
            registerActionSyncHandlers(
                webSocketClient,
                syncClient,
                onActionSyncStateChange,
                () => {
                    logger.debug('[useGameConnection] Seq gap detected — refreshing state');
                    void poller.refreshNow();
                }
            );
        }

        webSocketClient.onError(error => {
            logger.error('[useGameConnection] WebSocket error:', error);
        });

        registerBrowserHandlers();
        startTickPollingAt(getTickIntervalFromFocus());

        const connectPromise = webSocketClient.connect(gameId);
        connectPromise.catch(error => {
            logger.warn('[useGameConnection] WebSocket connect failed (tick polling will continue):', error);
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
        connectedOnGameEnd = undefined;
        stopTickPolling();
        if (webSocketClient != null) {
            webSocketClient.disconnect();
            webSocketClient = null;
        }
        poller = createTickPoller();
    }

    return { connect, disconnect, requestImmediateRefresh };
}
