/**
 * Composable for managing lobby WebSocket connections for real-time updates
 * Subscribes to a special "lobby" channel to receive instant notifications
 * when games are created, updated, or removed
 */

import { onMount } from 'svelte';
import { WebSocketClient } from 'multiplayer-framework/client';
import type { WebSocketConfig } from 'multiplayer-framework/shared';
import type { LobbyUpdateMessage } from 'multiplayer-framework/shared';
import { getLobbyChannelId } from 'multiplayer-framework/shared';

export interface UseLobbyWebSocketOptions {
    /** WebSocket configuration */
    config: WebSocketConfig;
    /** Game identifier for the lobby (e.g., 'galactic-conflict', 'into-the-singularity') */
    gameIdentifier: string;
    /** Callback when a lobby update is received (optional message for optimistic updates) */
    onUpdate: (message?: LobbyUpdateMessage) => void | Promise<void>;
    /** Whether to enable the WebSocket connection (default: true). Can be a reactive value. */
    enabled?: boolean | (() => boolean);
    /** Optional callback when connection status changes */
    onConnectionChange?: (connected: boolean) => void;
    /** Optional callback when connection errors occur - if provided, errors will be surfaced instead of silently caught */
    onError?: (error: Error) => void;
}

export function useLobbyWebSocket(options: UseLobbyWebSocketOptions) {
    const { config, gameIdentifier, onUpdate, enabled = true, onConnectionChange, onError } = options;

    let wsClient: WebSocketClient | null = null;
    let isConnected = false;
    let checkInterval: ReturnType<typeof setInterval> | null = null;
    let visibilityHandler: (() => void) | null = null;

    function updateConnectionStatus(connected: boolean) {
        if (isConnected !== connected) {
            isConnected = connected;
            onConnectionChange?.(connected);
        }
    }

    function isEnabled(): boolean {
        return typeof enabled === 'function' ? enabled() : enabled;
    }

    async function connect() {
        if (typeof window === 'undefined' || !isEnabled()) {
            return;
        }

        // Disconnect existing connection if any
        if (wsClient) {
            disconnect();
        }

        try {
            const lobbyChannelId = getLobbyChannelId(gameIdentifier);
            wsClient = new WebSocketClient(config, undefined, false);

            // Listen for lobby updates
            wsClient.on<LobbyUpdateMessage>('lobbyUpdate', message => {
                onUpdate(message);
            });

            wsClient.onError(error => {
                updateConnectionStatus(false);
                if (onError) {
                    const err: Error =
                        (error as any) instanceof Error ? (error as unknown as Error) : new Error(String(error));
                    onError(err);
                }
            });

            // Reload game list on every connection (initial + auto-reconnect).
            // Without this, games created during a brief disconnect are missed.
            wsClient.onConnected(() => {
                updateConnectionStatus(true);
                onUpdate(undefined);
            });

            // Connect and subscribe to lobby channel
            await wsClient.connect(lobbyChannelId);

            // onConnected fires synchronously during connect(), so no need to
            // duplicate the updateConnectionStatus/onUpdate calls here.
        } catch (error) {
            const err = error instanceof Error ? error : new Error(String(error));
            // Drop the failed client so the enabled-poll can retry. Keeping a
            // non-null wsClient here permanently disables lobby updates.
            if (wsClient) {
                wsClient.disconnect();
                wsClient = null;
            }
            updateConnectionStatus(false);

            if (onError) {
                onError(err);
            }
        }
    }

    function disconnect() {
        if (wsClient) {
            wsClient.disconnect();
            wsClient = null;
            updateConnectionStatus(false);
        }
    }

    async function checkAndUpdateConnection() {
        const shouldBeEnabled = isEnabled();
        if (shouldBeEnabled && !wsClient) {
            await connect();
        } else if (!shouldBeEnabled && wsClient) {
            disconnect();
        }
    }

    // Use onMount cleanup instead of onDestroy: SSR onDestroy reads ssr_context.r,
    // which is null when shared-ui resolves a different `svelte` copy than the game.
    onMount(() => {
        checkAndUpdateConnection();

        // Poll for enabled state changes (since we can't use $effect in .ts files)
        if (typeof window !== 'undefined') {
            checkInterval = setInterval(checkAndUpdateConnection, 500);

            // One snapshot when returning to the tab (reconnect path already calls onUpdate).
            visibilityHandler = () => {
                if (typeof document !== 'undefined' && !document.hidden && isEnabled()) {
                    if (!wsClient) {
                        void connect();
                    } else {
                        onUpdate(undefined);
                    }
                }
            };
            document.addEventListener('visibilitychange', visibilityHandler);
        }

        return () => {
            if (checkInterval) {
                clearInterval(checkInterval);
                checkInterval = null;
            }
            if (visibilityHandler && typeof document !== 'undefined') {
                document.removeEventListener('visibilitychange', visibilityHandler);
                visibilityHandler = null;
            }
            disconnect();
        };
    });

    return {
        isConnected: () => isConnected,
        reconnect: connect,
        disconnect
    };
}
