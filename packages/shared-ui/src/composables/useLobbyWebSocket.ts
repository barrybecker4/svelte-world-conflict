/**
 * Composable for managing lobby WebSocket connections for real-time updates
 * Subscribes to a special "lobby" channel to receive instant notifications
 * when games are created, updated, or removed
 */

import { onMount, onDestroy } from 'svelte';
import { WebSocketClient } from 'multiplayer-framework/client';
import type { WebSocketConfig } from 'multiplayer-framework/shared';
import type { LobbyUpdateMessage } from 'multiplayer-framework/shared';
import { getLobbyGameId } from 'multiplayer-framework/shared';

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
            const lobbyGameId = getLobbyGameId(gameIdentifier);
            wsClient = new WebSocketClient(config, undefined, false);
            
            // Listen for lobby updates
            wsClient.on<LobbyUpdateMessage>('lobbyUpdate', (message) => {
                console.log('[LobbyWebSocket] Received lobby update:', message);
                onUpdate(message);
            });

            // Handle connection errors
            wsClient.onError((error) => {
                console.error('[LobbyWebSocket] Error:', error);
                updateConnectionStatus(false);
                if (onError) {
                    const err: Error =
                        (error as any) instanceof Error ? (error as unknown as Error) : new Error(String(error));
                    onError(err);
                }
            });

            // Connect and subscribe to lobby channel
            await wsClient.connect(lobbyGameId);
            updateConnectionStatus(true);
            console.log('[LobbyWebSocket] Connected to lobby channel:', lobbyGameId);
            
            // Load current games immediately when connecting
            // This ensures new players see existing games that were created before they joined
            onUpdate(undefined);
        } catch (error) {
            const err = error instanceof Error ? error : new Error(String(error));
            console.error('[LobbyWebSocket] Failed to connect:', err);
            updateConnectionStatus(false);
            
            // If onError callback is provided, surface the error instead of silently catching it
            // This allows callers to fail fast and show errors to users
            if (onError) {
                onError(err);
            } else {
                // Only silently catch if no error handler - for backward compatibility
                console.warn('[LobbyWebSocket] Connection failed but no error handler provided');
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

    onMount(() => {
        // Initial check
        checkAndUpdateConnection();
        
        // Poll for enabled state changes (since we can't use $effect in .ts files)
        // Check every 500ms - this is lightweight and ensures responsiveness
        if (typeof window !== 'undefined') {
            checkInterval = setInterval(checkAndUpdateConnection, 500);
        }
    });

    onDestroy(() => {
        if (checkInterval) {
            clearInterval(checkInterval);
            checkInterval = null;
        }
        disconnect();
    });

    return {
        isConnected: () => isConnected,
        reconnect: connect,
        disconnect
    };
}
