/**
 * Shared in-game waiting room sync: WebSocket push + visibility-aware poll fallback.
 * See ADR 0011 (waiting-room-notify-contract).
 */

import { onMount } from 'svelte';
import { writable, type Writable } from 'svelte/store';
import { WebSocketClient } from 'multiplayer-framework/client';
import type { WebSocketConfig } from 'multiplayer-framework/shared';

export const WAITING_ROOM_POLL_MS = 2000;
export const PLAYING_POLL_MS = 2500;

export type WaitingRoomPollMode = 'waiting' | 'playing' | 'none';

export interface UseWaitingRoomSyncOptions<TGameState = unknown> {
    gameId: () => string;
    wsConfig: WebSocketConfig;
    playerId?: () => string | undefined;
    enabled: () => boolean;
    pollMode: () => WaitingRoomPollMode;
    fetchState: () => void | Promise<void>;
    onGameUpdate?: (data: TGameState) => void | Promise<void>;
    onGameStarted?: () => void;
    onConnectionChange?: (connected: boolean) => void;
    waitingPollMs?: number;
    playingPollMs?: number;
}

export interface UseWaitingRoomSyncResult {
    wsConnected: Writable<boolean>;
    reconnect: () => Promise<void>;
    disconnect: () => void;
}

export function useWaitingRoomSync<TGameState = unknown>(
    options: UseWaitingRoomSyncOptions<TGameState>
): UseWaitingRoomSyncResult {
    const {
        gameId,
        wsConfig,
        playerId,
        enabled,
        pollMode,
        fetchState,
        onGameUpdate,
        onGameStarted,
        onConnectionChange,
        waitingPollMs = WAITING_ROOM_POLL_MS,
        playingPollMs = PLAYING_POLL_MS
    } = options;

    const wsConnected = writable(false);
    let wsClient: WebSocketClient | null = null;
    let pollIntervalId: ReturnType<typeof setInterval> | null = null;
    let checkIntervalId: ReturnType<typeof setInterval> | null = null;
    let visibilityHandler: (() => void) | null = null;
    let currentPollMode: WaitingRoomPollMode = 'none';
    let connectedGameId: string | null = null;

    function setConnected(connected: boolean) {
        wsConnected.set(connected);
        onConnectionChange?.(connected);
    }

    function refreshState() {
        void Promise.resolve(fetchState()).catch(() => {});
    }

    function stopPolling() {
        if (pollIntervalId) {
            clearInterval(pollIntervalId);
            pollIntervalId = null;
        }
    }

    function startPolling(mode: WaitingRoomPollMode) {
        stopPolling();
        if (mode === 'none') return;
        if (mode !== 'waiting' && typeof document !== 'undefined' && document.hidden) return;

        const intervalMs = mode === 'waiting' ? waitingPollMs : playingPollMs;
        pollIntervalId = setInterval(refreshState, intervalMs);
    }

    function applyPollMode(mode: WaitingRoomPollMode) {
        if (currentPollMode === mode) return;
        currentPollMode = mode;
        startPolling(mode);
    }

    function setupVisibilityHandler() {
        if (typeof document === 'undefined' || visibilityHandler) return;

        visibilityHandler = () => {
            if (document.hidden) {
                if (currentPollMode === 'playing') {
                    stopPolling();
                }
                return;
            }
            refreshState();
            if (currentPollMode === 'playing') {
                startPolling(currentPollMode);
            }
        };
        document.addEventListener('visibilitychange', visibilityHandler);
    }

    function teardownVisibilityHandler() {
        if (visibilityHandler && typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', visibilityHandler);
            visibilityHandler = null;
        }
    }

    async function connect() {
        if (typeof window === 'undefined' || !enabled()) return;

        const currentGameId = gameId();
        if (!currentGameId) return;

        if (wsClient && connectedGameId === currentGameId) return;

        disconnect();

        try {
            const pid = playerId?.();
            wsClient = new WebSocketClient(wsConfig, pid);
            connectedGameId = currentGameId;

            wsClient.onConnectionChange(connected => {
                setConnected(connected);
                if (connected) refreshState();
            });

            wsClient.onConnected(() => {
                setConnected(true);
                refreshState();
            });

            wsClient.onGameUpdate(data => {
                if (onGameUpdate) {
                    void Promise.resolve(onGameUpdate(data as TGameState)).catch(() => {});
                }
                // ADR 0011: always silent-refetch while waiting, even when onGameUpdate handles
                // incremental playing updates (e.g. board deltas without roster fields).
                if (pollMode() === 'waiting') {
                    refreshState();
                } else if (!onGameUpdate) {
                    refreshState();
                }
            });
            wsClient.onGameStarted(() => {
                onGameStarted?.();
                refreshState();
            });
            wsClient.onPlayerJoined(() => refreshState());
            wsClient.on('playerLeft', () => refreshState());

            await wsClient.connect(currentGameId);
        } catch {
            setConnected(false);
        }
    }

    function disconnect() {
        if (wsClient) {
            wsClient.disconnect();
            wsClient = null;
        }
        connectedGameId = null;
        setConnected(false);
    }

    async function syncConnectionState() {
        const shouldEnable = enabled();
        const mode = pollMode();
        applyPollMode(mode);

        if (shouldEnable) {
            await connect();
            return;
        }
        disconnect();
        stopPolling();
        currentPollMode = 'none';
    }

    // Prefer onMount cleanup over onDestroy (SSR-safe across duplicate svelte copies).
    onMount(() => {
        setupVisibilityHandler();
        void syncConnectionState();
        if (typeof window !== 'undefined') {
            checkIntervalId = setInterval(() => {
                void syncConnectionState();
            }, 500);
        }

        return () => {
            if (checkIntervalId) {
                clearInterval(checkIntervalId);
                checkIntervalId = null;
            }
            teardownVisibilityHandler();
            stopPolling();
            disconnect();
        };
    });

    return {
        wsConnected,
        reconnect: connect,
        disconnect
    };
}
