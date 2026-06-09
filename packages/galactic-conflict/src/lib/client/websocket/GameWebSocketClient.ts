/**
 * WebSocket client for Galactic Conflict real-time updates
 * Provides full type safety for game state and messages
 */

import { WebSocketClient } from 'multiplayer-framework/client';
import type { BaseMessage } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import { updateGameState, isConnected } from '$lib/client/stores/gameStateStore';
import type { GalacticGameStateData } from '$lib/game/entities/gameTypes';
import { logger } from 'multiplayer-framework/shared';

/**
 * Game-specific outgoing message types
 * Extend this as needed for custom WebSocket messages
 */
export type GalacticConflictMessage = BaseMessage;

export class GameWebSocketClient {
    private client: WebSocketClient<GalacticGameStateData, GalacticConflictMessage>;
    private gameId: string | null = null;

    constructor() {
        this.client = new WebSocketClient<GalacticGameStateData, GalacticConflictMessage>(WEBSOCKET_CONFIG);
        this.setupEventHandlers();
    }

    private isStaleGameState(stateGameId: string | null | undefined): boolean {
        return (
            this.gameId != null &&
            stateGameId != null &&
            stateGameId !== this.gameId
        );
    }

    private setupEventHandlers(): void {
        this.client.onGameUpdate((gameState, message) => {
            console.log('[WebSocketClient] Received game update:', {
                hasGameState: !!gameState,
                recentBattleReplays: gameState?.recentBattleReplays?.length ?? 0,
                armadas: gameState?.armadas?.length ?? 0
            });
            if (!gameState) return;

            const msgGameId = message && 'gameId' in message ? (message.gameId as string) : null;
            const stateGameId = gameState.gameId;
            const mismatch =
                this.isStaleGameState(stateGameId) ||
                (this.gameId != null && msgGameId != null && msgGameId !== this.gameId);

            if (mismatch) {
                logger.warn(
                    `Blocked WS gameUpdate: client=${this.gameId} state=${stateGameId} msg=${msgGameId}`
                );
                return;
            }
            updateGameState(gameState, 'websocket:gameUpdate');
        });

        this.client.onGameStarted(gameState => {
            logger.debug('Game started');
            if (!gameState || this.isStaleGameState(gameState.gameId)) {
                if (gameState) {
                    logger.warn(
                        `Blocked WS gameStarted: client=${this.gameId} state=${gameState.gameId}`
                    );
                }
                return;
            }
            updateGameState(gameState, 'websocket:gameStarted');
        });

        this.client.onPlayerJoined(gameState => {
            logger.debug('Player joined');
            if (!gameState || this.isStaleGameState(gameState.gameId)) {
                if (gameState) {
                    logger.warn(
                        `Blocked WS playerJoined: client=${this.gameId} state=${gameState.gameId}`
                    );
                }
                return;
            }
            updateGameState(gameState, 'websocket:playerJoined');
        });

        this.client.onGameEnded(gameState => {
            logger.debug('Game ended');
            if (!gameState || this.isStaleGameState(gameState.gameId)) {
                if (gameState) {
                    logger.warn(
                        `Blocked WS gameEnded: client=${this.gameId} state=${gameState.gameId}`
                    );
                }
                return;
            }
            updateGameState(gameState, 'websocket:gameEnded');
        });

        this.client.onError(error => {
            logger.error('WebSocket error:', error);
        });

        this.client.onConnected(() => {
            logger.info('WebSocket connected');
            isConnected.set(true);
        });

        this.client.onDisconnected(() => {
            logger.warn('WebSocket disconnected');
            isConnected.set(false);

            const gameId = this.gameId;
            if (gameId) {
                logger.info('Attempting to reconnect in 2 seconds...');
                setTimeout(() => {
                    if (!this.isConnected() && this.gameId === gameId) {
                        this.connect(gameId).catch(err => logger.error('Reconnect failed', err));
                    }
                }, 2000);
            }
        });
    }

    /**
     * Connect to a game - throws if connection fails
     */
    async connect(gameId: string): Promise<void> {
        this.gameId = gameId;

        try {
            this.setupEventHandlers();
            await this.client.connect(gameId);
            this.client.startKeepAlive(30000);
        } catch (error) {
            logger.error('Failed to connect:', error);
            throw error;
        }
    }

    /**
     * Disconnect from the current game
     */
    disconnect(): void {
        // Clear gameId before disconnect so auto-reconnect cannot target a stale game
        this.gameId = null;
        this.client.disconnect();
        isConnected.set(false);
    }

    isConnected(): boolean {
        return this.client.isConnected();
    }

    on<TPayload = unknown>(messageType: string, callback: (data: TPayload) => void): void {
        this.client.on<TPayload>(messageType, callback);
    }

    send(message: GalacticConflictMessage): void {
        this.client.send(message);
    }
}

let clientInstance: GameWebSocketClient | null = null;

export function getWebSocketClient(): GameWebSocketClient {
    if (!clientInstance) {
        clientInstance = new GameWebSocketClient();
    }
    return clientInstance;
}
