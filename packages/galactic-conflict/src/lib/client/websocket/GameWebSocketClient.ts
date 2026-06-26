/**
 * WebSocket client for Galactic Conflict real-time updates
 */

import { WebSocketClient } from 'multiplayer-framework/client';
import type { BaseMessage, GameActionMessage, GameSnapshotMessage } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import { isConnected } from '$lib/client/stores/gameStateStore';
import type { GalacticGameStateData } from '$lib/game/entities/gameTypes';
import type { GalacticConflictAction } from '$lib/game/actions/types';
import { logger } from 'multiplayer-framework/shared';

export type GalacticConflictGameSnapshotMessage = GameSnapshotMessage<GalacticGameStateData>;
export type GalacticConflictGameActionMessage = GameActionMessage<GalacticConflictAction>;
export type GalacticConflictMessage = BaseMessage;

export type GameUpdateHandler = (gameState: GalacticGameStateData, message?: GalacticConflictMessage) => void;
export type GameActionHandler = (msg: GalacticConflictGameActionMessage) => void;
export type GameSnapshotHandler = (msg: GalacticConflictGameSnapshotMessage) => void;

export class GameWebSocketClient {
    private client: WebSocketClient<GalacticGameStateData, GalacticConflictMessage>;
    private gameId: string | null = null;
    private onGameUpdateHandler: GameUpdateHandler | null = null;
    private onGameActionHandler: GameActionHandler | null = null;
    private onGameSnapshotHandler: GameSnapshotHandler | null = null;
    private connectionCallback: ((connected: boolean) => void) | null = null;

    constructor() {
        this.client = new WebSocketClient<GalacticGameStateData, GalacticConflictMessage>(WEBSOCKET_CONFIG);
        this.client.onConnectionChange(connected => {
            isConnected.set(connected);
            this.connectionCallback?.(connected);
        });
        this.setupEventHandlers();
    }

    onConnectionChange(callback: (connected: boolean) => void): () => void {
        this.connectionCallback = callback;
        callback(this.isConnected());
        return () => {
            if (this.connectionCallback === callback) {
                this.connectionCallback = null;
            }
        };
    }

    private isStaleGameState(stateGameId: string | null | undefined): boolean {
        return this.gameId != null && stateGameId != null && stateGameId !== this.gameId;
    }

    onGameUpdate(handler: GameUpdateHandler): void {
        this.onGameUpdateHandler = handler;
    }

    onGameAction(handler: GameActionHandler): void {
        this.onGameActionHandler = handler;
        this.registerSyncHandlers();
    }

    onGameSnapshot(handler: GameSnapshotHandler): void {
        this.onGameSnapshotHandler = handler;
        this.registerSyncHandlers();
    }

    private registerSyncHandlers(): void {
        if (this.onGameActionHandler) {
            this.client.on('gameAction', this.onGameActionHandler as (msg: GalacticConflictMessage) => void);
        }
        if (this.onGameSnapshotHandler) {
            this.client.on('gameSnapshot', this.onGameSnapshotHandler as (msg: GalacticConflictMessage) => void);
        }
    }

    private setupEventHandlers(): void {
        this.client.onGameUpdate((gameState, message) => {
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

            if (gameState.status === 'ACTIVE') {
                logger.debug('Ignoring legacy gameUpdate for ACTIVE play (action-sync)');
                return;
            }

            this.onGameUpdateHandler?.(gameState, message);
        });

        this.client.onGameStarted(gameState => {
            logger.debug('Game started');
            if (!gameState || this.isStaleGameState(gameState.gameId)) {
                if (gameState) {
                    logger.warn(`Blocked WS gameStarted: client=${this.gameId} state=${gameState.gameId}`);
                }
                return;
            }
            this.onGameUpdateHandler?.(gameState);
        });

        this.client.onPlayerJoined(gameState => {
            logger.debug('Player joined');
            if (!gameState || this.isStaleGameState(gameState.gameId)) {
                if (gameState) {
                    logger.warn(`Blocked WS playerJoined: client=${this.gameId} state=${gameState.gameId}`);
                }
                return;
            }
            this.onGameUpdateHandler?.(gameState);
        });

        this.client.onGameEnded(gameState => {
            logger.debug('Game ended');
            if (!gameState || this.isStaleGameState(gameState.gameId)) {
                if (gameState) {
                    logger.warn(`Blocked WS gameEnded: client=${this.gameId} state=${gameState.gameId}`);
                }
                return;
            }
            this.onGameUpdateHandler?.(gameState);
        });

        this.client.onError(error => {
            logger.error('WebSocket error:', error);
        });

        this.client.onConnected(() => {
            logger.info('WebSocket connected');
            this.registerSyncHandlers();
        });

        this.client.onDisconnected(() => {
            logger.warn('WebSocket disconnected');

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

    async connect(gameId: string): Promise<void> {
        this.gameId = gameId;
        // Waiting room disconnect clears messageHandler callbacks; re-register before connect.
        this.setupEventHandlers();
        this.registerSyncHandlers();

        try {
            await this.client.connect(gameId);
            this.client.startKeepAlive(30000);
            isConnected.set(this.client.isConnected());
        } catch (error) {
            logger.error('Failed to connect:', error);
            throw error;
        }
    }

    disconnect(): void {
        this.gameId = null;
        this.client.disconnect();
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

export function resetWebSocketClientForTests(): void {
    clientInstance = null;
}
