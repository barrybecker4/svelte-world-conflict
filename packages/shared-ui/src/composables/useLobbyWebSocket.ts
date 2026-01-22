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
    /** Callback when a lobby update is received */
    onUpdate: () => void | Promise<void>;
    /** Whether to enable the WebSocket connection (default: true). Can be a reactive value. */
    enabled?: boolean | (() => boolean);
    /** Optional callback when connection status changes */
    onConnectionChange?: (connected: boolean) => void;
}

export function useLobbyWebSocket(options: UseLobbyWebSocketOptions) {
    const { config, gameIdentifier, onUpdate, enabled = true, onConnectionChange } = options;
    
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
                onUpdate();
            });

            // Handle connection errors
            wsClient.onError((error) => {
                console.warn('[LobbyWebSocket] Error:', error);
            });

            // Connect and subscribe to lobby channel
            await wsClient.connect(lobbyGameId);
            updateConnectionStatus(true);
            console.log('[LobbyWebSocket] Connected to lobby channel:', lobbyGameId);
        } catch (error) {
            console.warn('[LobbyWebSocket] Failed to connect:', error);
            updateConnectionStatus(false);
            // Don't throw - WebSocket is optional, polling will still work
        }
    }

    function disconnect() {
        if (wsClient) {
            wsClient.disconnect();
            wsClient = null;
            updateConnectionStatus(false);
        }
    }

    function checkAndUpdateConnection() {
        const shouldBeEnabled = isEnabled();
        if (shouldBeEnabled && !wsClient) {
            connect();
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
