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

    private setupEventHandlers(): void {
        // Game state updates - fully typed, no more `any` or manual casting!
        this.client.onGameUpdate((gameState, message) => {
            console.log('[WebSocketClient] Received game update:', {
                hasGameState: !!gameState,
                recentBattleReplays: gameState?.recentBattleReplays?.length ?? 0,
                armadas: gameState?.armadas?.length ?? 0
            });
            // #region agent log
            const msgGameId = message && 'gameId' in message ? (message.gameId as string) : null;
            const stateGameId = gameState?.gameId ?? null;
            const clientGameId = this.gameId;
            const mismatch =
                clientGameId != null &&
                ((stateGameId != null && stateGameId !== clientGameId) ||
                    (msgGameId != null && msgGameId !== clientGameId));
            fetch('http://127.0.0.1:7494/ingest/faa034d8-cb40-416d-a281-23fedcce442e', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': '9ec711' },
                body: JSON.stringify({
                    sessionId: '9ec711',
                    location: 'GameWebSocketClient.ts:onGameUpdate',
                    message: mismatch ? 'WS gameUpdate gameId mismatch' : 'WS gameUpdate',
                    data: {
                        clientGameId,
                        msgGameId,
                        stateGameId,
                        mismatch,
                        msgType: message?.type
                    },
                    timestamp: Date.now(),
                    hypothesisId: 'H1'
                })
            }).catch(() => {});
            // #endregion
            if (gameState && !mismatch) {
                updateGameState(gameState, 'websocket:gameUpdate');
            } else if (gameState && mismatch) {
                const msg = `Blocked WS gameUpdate: client=${clientGameId} state=${stateGameId} msg=${msgGameId}`;
                console.warn(`[GalacticConflict] ${msg}`);
                logger.warn(msg);
            }
        });

        // Game started
        this.client.onGameStarted(gameState => {
            logger.debug('Game started');
            // #region agent log
            fetch('http://127.0.0.1:7494/ingest/faa034d8-cb40-416d-a281-23fedcce442e', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': '9ec711' },
                body: JSON.stringify({
                    sessionId: '9ec711',
                    location: 'GameWebSocketClient.ts:onGameStarted',
                    message: 'WS gameStarted',
                    data: {
                        clientGameId: this.gameId,
                        stateGameId: gameState?.gameId ?? null
                    },
                    timestamp: Date.now(),
                    hypothesisId: 'H1'
                })
            }).catch(() => {});
            // #endregion
            const stateGameId = gameState?.gameId ?? null;
            const wsMismatch =
                this.gameId != null && stateGameId != null && stateGameId !== this.gameId;
            if (gameState && !wsMismatch) {
                updateGameState(gameState, 'websocket:gameStarted');
            } else if (gameState && wsMismatch) {
                const msg = `Blocked WS gameStarted: client=${this.gameId} state=${stateGameId}`;
                console.warn(`[GalacticConflict] ${msg}`);
                logger.warn(msg);
            }
        });

        // Player joined
        this.client.onPlayerJoined(gameState => {
            logger.debug('Player joined');
            // gameState contains player info if needed
        });

        // Game ended
        this.client.onGameEnded(gameState => {
            logger.debug('Game ended');
            const stateGameId = gameState?.gameId ?? null;
            const wsMismatch =
                this.gameId != null && stateGameId != null && stateGameId !== this.gameId;
            if (gameState && !wsMismatch) {
                updateGameState(gameState, 'websocket:gameEnded');
            } else if (gameState && wsMismatch) {
                const msg = `Blocked WS gameEnded: client=${this.gameId} state=${stateGameId}`;
                console.warn(`[GalacticConflict] ${msg}`);
                logger.warn(msg);
            }
        });

        // Error handling
        this.client.onError(error => {
            logger.error('WebSocket error:', error);
        });

        // Connection events
        this.client.onConnected(() => {
            logger.info('WebSocket connected');
            isConnected.set(true);
        });

        this.client.onDisconnected(() => {
            logger.warn('WebSocket disconnected');
            isConnected.set(false);

            // Auto-reconnect logic for better resilience
            const gameId = this.gameId;
            // #region agent log
            fetch('http://127.0.0.1:7494/ingest/faa034d8-cb40-416d-a281-23fedcce442e', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': '9ec711' },
                body: JSON.stringify({
                    sessionId: '9ec711',
                    location: 'GameWebSocketClient.ts:onDisconnected',
                    message: 'WS disconnected, scheduling reconnect check',
                    data: { gameId, willScheduleReconnect: !!gameId },
                    timestamp: Date.now(),
                    hypothesisId: 'H6'
                })
            }).catch(() => {});
            // #endregion
            if (gameId) {
                logger.info('Attempting to reconnect in 2 seconds...');
                setTimeout(() => {
                    const willReconnect = !this.isConnected() && this.gameId === gameId;
                    // #region agent log
                    fetch('http://127.0.0.1:7494/ingest/faa034d8-cb40-416d-a281-23fedcce442e', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': '9ec711' },
                        body: JSON.stringify({
                            sessionId: '9ec711',
                            location: 'GameWebSocketClient.ts:reconnectTimer',
                            message: willReconnect ? 'WS auto-reconnect firing' : 'WS auto-reconnect skipped',
                            data: {
                                scheduledGameId: gameId,
                                currentGameId: this.gameId,
                                isConnected: this.isConnected(),
                                willReconnect
                            },
                            timestamp: Date.now(),
                            hypothesisId: 'H6'
                        })
                    }).catch(() => {});
                    // #endregion
                    if (willReconnect) {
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
        // #region agent log
        fetch('http://127.0.0.1:7494/ingest/faa034d8-cb40-416d-a281-23fedcce442e', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': '9ec711' },
            body: JSON.stringify({
                sessionId: '9ec711',
                location: 'GameWebSocketClient.ts:connect',
                message: 'WS connect',
                data: { gameId, previousGameId: this.gameId },
                timestamp: Date.now(),
                hypothesisId: 'H2'
            })
        }).catch(() => {});
        // #endregion
        this.gameId = gameId;

        try {
            // Setup event handlers BEFORE connecting to ensure we don't miss
            // the 'connected' event, especially after a previous disconnect()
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
        // #region agent log
        const disconnectingGameId = this.gameId;
        fetch('http://127.0.0.1:7494/ingest/faa034d8-cb40-416d-a281-23fedcce442e', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': '9ec711' },
            body: JSON.stringify({
                sessionId: '9ec711',
                location: 'GameWebSocketClient.ts:disconnect',
                message: 'WS disconnect called',
                data: { disconnectingGameId },
                timestamp: Date.now(),
                hypothesisId: 'H6'
            })
        }).catch(() => {});
        // #endregion
        // Clear gameId before disconnect so auto-reconnect cannot target a stale game
        this.gameId = null;
        this.client.disconnect();
        isConnected.set(false);
    }

    /**
     * Check if connected
     */
    isConnected(): boolean {
        return this.client.isConnected();
    }

    /**
     * Register custom event handler with typed payload
     */
    on<TPayload = unknown>(messageType: string, callback: (data: TPayload) => void): void {
        this.client.on<TPayload>(messageType, callback);
    }

    /**
     * Send a typed message
     */
    send(message: GalacticConflictMessage): void {
        this.client.send(message);
    }
}

// Singleton instance
let clientInstance: GameWebSocketClient | null = null;

export function getWebSocketClient(): GameWebSocketClient {
    if (!clientInstance) {
        clientInstance = new GameWebSocketClient();
    }
    return clientInstance;
}
