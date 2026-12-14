/**
 * Shared in-game waiting room sync: WebSocket push only, with a refetch on every (re)connect
 * and when the tab becomes visible again. No interval polling.
 * See ADR 0011 (waiting-room-notify-contract).
 */

import { onMount } from 'svelte';
import { writable, type Writable } from 'svelte/store';
import { WebSocketClient } from 'multiplayer-framework/client';
import type { WebSocketConfig } from 'multiplayer-framework/shared';

/** 'waiting' makes every gameUpdate trigger a refetch; 'none' marks the sync as inactive. */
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
        onConnectionChange
    } = options;

    const wsConnected = writable(false);
    let wsClient: WebSocketClient | null = null;
    let checkIntervalId: ReturnType<typeof setInterval> | null = null;
    let connectedGameId: string | null = null;
    let visibilityHandler: (() => void) | null = null;

    function setConnected(connected: boolean) {
        wsConnected.set(connected);
        onConnectionChange?.(connected);
    }

    function refreshState() {
        void Promise.resolve(fetchState()).catch(() => {});
    }

    async function connect() {
        if (typeof window === 'undefined' || !enabled()) return;

        const currentGameId = gameId();
        if (!currentGameId) return;

        if (wsClient && connectedGameId === currentGameId) return;

        disconnectClientOnly();

        try {
            const pid = playerId?.();
            // Keep the socket alive across tab hide (phones lock often in lobbies).
            // Reconnect + one snapshot still run via onConnected / visibility handler.
            wsClient = new WebSocketClient(wsConfig, pid, false);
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

    function disconnectClientOnly() {
        if (wsClient) {
            wsClient.disconnect();
            wsClient = null;
        }
        connectedGameId = null;
    }

    function disconnect() {
        disconnectClientOnly();
        setConnected(false);
    }

    async function syncConnectionState() {
        if (enabled()) {
            await connect();
            return;
        }
        disconnect();
    }

    async function onBecameVisible() {
        if (!enabled()) return;
        if (!wsClient || !wsClient.connected) {
            // Force a fresh subscribe when the prior client dropped while backgrounded.
            disconnectClientOnly();
            await connect();
            return;
        }
        // Socket stayed up: still take one snapshot in case a push was missed.
        refreshState();
    }

    // Prefer onMount cleanup over onDestroy (SSR-safe across duplicate svelte copies).
    onMount(() => {
        void syncConnectionState();
        if (typeof window !== 'undefined') {
            checkIntervalId = setInterval(() => {
                void syncConnectionState();
            }, 500);

            visibilityHandler = () => {
                if (typeof document !== 'undefined' && !document.hidden) {
                    void onBecameVisible();
                }
            };
            document.addEventListener('visibilitychange', visibilityHandler);
        }

        return () => {
            if (checkIntervalId) {
                clearInterval(checkIntervalId);
                checkIntervalId = null;
            }
            if (visibilityHandler && typeof document !== 'undefined') {
                document.removeEventListener('visibilitychange', visibilityHandler);
                visibilityHandler = null;
            }
            disconnect();
        };
    });

    return {
        wsConnected,
        reconnect: connect,
        disconnect
    };
}
