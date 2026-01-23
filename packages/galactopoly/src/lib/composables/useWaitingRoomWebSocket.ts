/**
 * Composable for managing WebSocket connection in waiting room
 */
import { onMount } from 'svelte';
import { writable } from 'svelte/store';
import type { PendingGameData, GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
import { WebSocketClient } from 'multiplayer-framework/client';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import { logger } from 'multiplayer-framework/shared';
import { loadGameCreator } from '$lib/client/stores/clientStorage';

export interface WaitingRoomWebSocketCallbacks {
    onGameStarted: (gameId: string) => void;
    onGameUpdate: (game: PendingGameData | null) => Promise<void>;
}

export function useWaitingRoomWebSocket(
    gameId: string | (() => string),
    game: { value: PendingGameData | null },
    callbacks: WaitingRoomWebSocketCallbacks
): { isConnected: { value: boolean } } {
    const getGameId = typeof gameId === 'function' ? gameId : () => gameId;
    let wsClient: WebSocketClient<GalactopolyGameStateData> | null = null;
    let pollInterval: ReturnType<typeof setInterval> | null = null;
    const isConnected = { value: false };

    async function checkGameStatus(apiClient: any) {
        // Only run in browser (not during SSR)
        if (typeof window === 'undefined') return;

        try {
            const currentGame = await apiClient.getGameState();

            // If game has started, trigger the event
            if (currentGame.status === 'ACTIVE' && game.value?.status === 'PENDING') {
                logger.debug('[WaitingRoom] Game status changed to ACTIVE via polling');
                callbacks.onGameStarted(getGameId());
            }

            // Update local game state
            game.value = currentGame;
        } catch (error) {
            logger.warn('[WaitingRoom] Error checking game status:', error);
        }
    }

    function startPolling(apiClient: any) {
        // Poll every 2 seconds as a fallback if WebSocket notification is missed
        pollInterval = setInterval(() => {
            checkGameStatus(apiClient);
        }, 2000);
    }

    async function setupWebSocket(apiClient: any) {
        // Only setup WebSocket in browser (not during SSR)
        if (typeof window === 'undefined') return;

        const currentGameId = getGameId();
        if (!currentGameId) {
            logger.debug('[WaitingRoom] Skipping WebSocket setup - missing gameId');
            return;
        }

        try {
            const currentPlayer = loadGameCreator(currentGameId);
            const playerId = currentPlayer?.playerId;

            // playerId is optional - allow connection without it (e.g., for Quick Join before player has joined)
            logger.debug(`[WaitingRoom] Setting up WebSocket for game ${currentGameId}, player ${playerId || 'none'}`);

            // WebSocketClient auto-subscribes on connect(gameId)
            // Pass playerId so the server can track disconnects (optional)
            wsClient = new WebSocketClient<GalactopolyGameStateData>(WEBSOCKET_CONFIG, playerId);

            // Listen for connection state changes FIRST, before connecting
            // This ensures we capture the connection status accurately
            wsClient.onConnectionChange((connected) => {
                isConnected.value = connected;
                logger.debug(`[WaitingRoom] WebSocket connection state changed: ${connected ? 'connected' : 'disconnected'}`);

                // When connected, check if game has already started (in case we missed the notification)
                if (connected && game.value?.status === 'ACTIVE') {
                    logger.debug('[WaitingRoom] Game already ACTIVE when WebSocket connected, triggering gameStarted');
                    callbacks.onGameStarted(currentGameId);
                }
            });

            // Listen for game started messages
            wsClient.onGameStarted(() => {
                logger.debug('[WaitingRoom] Received gameStarted WebSocket message');
                callbacks.onGameStarted(currentGameId);
            });

            // Listen for player joined messages
            wsClient.onPlayerJoined(async (data: any) => {
                logger.debug('[WaitingRoom] Received playerJoined WebSocket message', data);
                // Refresh game state to show updated player list
                if (typeof window !== 'undefined') {
                    await checkGameStatus(apiClient);
                }
            });

            // Listen for game update messages (for pending games, this can indicate player list changes)
            wsClient.onGameUpdate(async (data: any) => {
                logger.debug('[WaitingRoom] Received gameUpdate WebSocket message', data);
                if (typeof window !== 'undefined') {
                    // Check if game has started
                    if (data?.status === 'ACTIVE' && game.value?.status === 'PENDING') {
                        logger.debug('[WaitingRoom] Game transitioned to ACTIVE via gameUpdate');
                        callbacks.onGameStarted(currentGameId);
                    } else if (game.value?.status === 'PENDING') {
                        // For pending games, refresh to show updated player list
                        await callbacks.onGameUpdate(game.value);
                    }
                }
            });

            // Listen for player left messages
            wsClient.on('playerLeft', async (data: any) => {
                logger.debug('[WaitingRoom] Received playerLeft WebSocket message', data);
                // Refresh game state to show updated player list
                if (typeof window !== 'undefined') {
                    await checkGameStatus(apiClient);
                }
            });

            // Wait for connection to be established
            // Don't manually set isConnected here - let onConnectionChange callback handle it
            await wsClient.connect(currentGameId);
            wsClient.startKeepAlive();

            logger.debug('[WaitingRoom] WebSocket setup complete');
        } catch (error) {
            logger.warn('[WaitingRoom] WebSocket setup failed:', error);
            isConnected.value = false;
        }
    }

    onMount(async () => {
        // Only setup WebSocket in browser (not during SSR)
        if (typeof window === 'undefined') return;

        const { GameApiClient } = await import('$lib/client/gameController/GameApiClient');
        const currentGameId = getGameId();
        const apiClient = new GameApiClient(currentGameId);

        await setupWebSocket(apiClient);
        startPolling(apiClient);

        return () => {
            // Cleanup WebSocket on unmount
            if (wsClient) {
                logger.debug('[WaitingRoom] Cleaning up WebSocket connection');
                wsClient.disconnect();
                wsClient = null;
            }
            // Cleanup polling
            if (pollInterval) {
                clearInterval(pollInterval);
                pollInterval = null;
            }
            isConnected.value = false;
        };
    });

    return { isConnected };
}
