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
    const isConnected = { value: false };

    async function refreshGameState(apiClient: any) {
        // Only run in browser (not during SSR)
        if (typeof window === 'undefined') return;

        try {
            const currentGame = await apiClient.getGameState();

            // If game has started, trigger the event
            if (currentGame.status === 'ACTIVE' && game.value?.status === 'PENDING') {
                logger.debug('[WaitingRoom] Game status changed to ACTIVE');
                callbacks.onGameStarted(getGameId());
            }

            // Update local game state
            game.value = currentGame;
        } catch (error) {
            logger.warn('[WaitingRoom] Error refreshing game state:', error);
        }
    }

    function setupConnectionHandler(currentGameId: string): void {
        wsClient!.onConnectionChange(connected => {
            isConnected.value = connected;
            logger.debug(
                `[WaitingRoom] WebSocket connection state changed: ${connected ? 'connected' : 'disconnected'}`
            );

            if (connected && game.value?.status === 'ACTIVE') {
                logger.debug('[WaitingRoom] Game already ACTIVE when WebSocket connected, triggering gameStarted');
                callbacks.onGameStarted(currentGameId);
            }
        });
    }

    function setupGameStartedHandler(currentGameId: string): void {
        wsClient!.onGameStarted(() => {
            logger.debug('[WaitingRoom] Received gameStarted WebSocket message');
            callbacks.onGameStarted(currentGameId);
        });
    }

    function setupPlayerJoinedHandler(apiClient: any): void {
        wsClient!.onPlayerJoined(async (data: any) => {
            logger.debug('[WaitingRoom] Received playerJoined WebSocket message', data);
            if (typeof window !== 'undefined') {
                await refreshGameState(apiClient);
            }
        });
    }

    function setupGameUpdateHandler(currentGameId: string): void {
        wsClient!.onGameUpdate(async (data: any) => {
            logger.debug('[WaitingRoom] Received gameUpdate WebSocket message', data);
            if (typeof window !== 'undefined') {
                if (data?.status === 'ACTIVE' && game.value?.status === 'PENDING') {
                    logger.debug('[WaitingRoom] Game transitioned to ACTIVE via gameUpdate');
                    callbacks.onGameStarted(currentGameId);
                } else if (game.value?.status === 'PENDING') {
                    await callbacks.onGameUpdate(game.value);
                }
            }
        });
    }

    function setupPlayerLeftHandler(apiClient: any): void {
        wsClient!.on('playerLeft', async (data: any) => {
            logger.debug('[WaitingRoom] Received playerLeft WebSocket message', data);
            if (typeof window !== 'undefined') {
                await refreshGameState(apiClient);
            }
        });
    }

    async function setupWebSocket(apiClient: any) {
        if (typeof window === 'undefined') return;

        const currentGameId = getGameId();
        if (!currentGameId) {
            logger.debug('[WaitingRoom] Skipping WebSocket setup - missing gameId');
            return;
        }

        try {
            const currentPlayer = loadGameCreator(currentGameId);
            const playerId = currentPlayer?.playerId;

            logger.debug(`[WaitingRoom] Setting up WebSocket for game ${currentGameId}, player ${playerId || 'none'}`);

            wsClient = new WebSocketClient<GalactopolyGameStateData>(WEBSOCKET_CONFIG, playerId);

            setupConnectionHandler(currentGameId);
            setupGameStartedHandler(currentGameId);
            setupPlayerJoinedHandler(apiClient);
            setupGameUpdateHandler(currentGameId);
            setupPlayerLeftHandler(apiClient);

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

        return () => {
            // Cleanup WebSocket on unmount
            if (wsClient) {
                logger.debug('[WaitingRoom] Cleaning up WebSocket connection');
                wsClient.disconnect();
                wsClient = null;
            }
            isConnected.value = false;
        };
    });

    return { isConnected };
}
