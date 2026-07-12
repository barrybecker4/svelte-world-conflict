/**
 * Centralized WebSocket notification service for Galactopoly
 */

import type { GalactopolyGameStateData, Player } from '$lib/game/entities/gameTypes';
import type { GalactopolyWireAction } from '$lib/game/actions/types';
import type { ReduceGalactopolyResult } from '$lib/game/actions/reduce';
import {
    createGameNotifier,
    createLobbyNotifier,
    getWorkerHttpUrl,
    isLocalDevelopment,
    logger,
    getLobbyGameId,
    type BaseMessage
} from 'multiplayer-framework/shared';
import type { NotificationResponse } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import type { GameRecord } from '$lib/server/storage/types';
import { gameRecordToLobbySummary } from '$lib/server/lobby/lobbySummary';

/** Payload for player lifecycle events */
interface PlayerEventPayload {
    player?: Player;
    playerId?: string;
    gameState?: GalactopolyGameStateData | GameRecord;
    gameId?: string;
}

const gameNotifier = createGameNotifier<GalactopolyGameStateData, GalactopolyWireAction>({
    config: WEBSOCKET_CONFIG,
    // Lobby DO cold starts on Pages can exceed the default 3s
    timeout: 8000
});

class WebSocketNotifier {
    private readonly timeout = 3000;
    private workerUrl: string | null = null;

    async gameAction(gameId: string, seq: number, action: GalactopolyWireAction): Promise<void> {
        await this.withErrorHandling('gameAction', () => gameNotifier.gameAction(gameId, seq, action));
    }

    async gameSnapshot(
        gameId: string,
        gameState: GalactopolyGameStateData,
        seq: number,
        presentation?: ReduceGalactopolyResult
    ): Promise<void> {
        if (presentation) {
            await this.withErrorHandling('gameSnapshot', () =>
                gameNotifier.notify(gameId, {
                    type: 'gameSnapshot',
                    gameId,
                    gameState,
                    seq,
                    presentation,
                    timestamp: Date.now()
                } as BaseMessage)
            );
            return;
        }
        await this.withErrorHandling('gameSnapshot', () => gameNotifier.gameSnapshot(gameId, gameState, seq));
    }

    async playerJoined(gameId: string, game: GameRecord): Promise<void> {
        await this.send(gameId, 'playerJoined', { gameId, gameState: game });
    }

    async gameUpdate(gameId: string, game: GameRecord): Promise<void> {
        await this.send(gameId, 'gameUpdate', { gameId, gameState: game });
    }

    async playerLeft(gameId: string, playerId: string, game: GameRecord): Promise<void> {
        await this.send(gameId, 'playerLeft', { gameId, playerId, gameState: game });
    }

    async gameStarted(gameId: string, gameState: GalactopolyGameStateData): Promise<void> {
        await this.send(gameId, 'gameStarted', { gameId, gameState });
    }

    async lobbyGameCreated(game: GameRecord): Promise<void> {
        await this.getLobbyNotifier().lobbyGameCreated(game);
    }

    async lobbyGameUpdated(game: GameRecord): Promise<void> {
        await this.getLobbyNotifier().lobbyGameUpdated(game);
    }

    async lobbyGameRemoved(gameId: string): Promise<void> {
        await this.getLobbyNotifier().lobbyGameRemoved(gameId);
    }

    private getLobbyNotifier() {
        return createLobbyNotifier({
            gameIdentifier: 'galactopoly',
            config: WEBSOCKET_CONFIG,
            toSummary: game => gameRecordToLobbySummary(game as GameRecord),
            sendLobbyMessage: message => gameNotifier.notify(getLobbyGameId('galactopoly'), message as BaseMessage)
        });
    }

    private async withErrorHandling(type: string, fn: () => Promise<void>): Promise<void> {
        try {
            await fn();
        } catch (error) {
            logger.error(`[WebSocketNotifier] Failed to send ${type}:`, error instanceof Error ? error.message : error);
            throw error;
        }
    }

    private async send(gameId: string, type: string, payload: PlayerEventPayload): Promise<void> {
        try {
            const workerUrl = this.getWorkerUrl();
            logger.info(
                `[WebSocketNotifier] Sending ${type} for game ${gameId.substring(0, 12)} to ${workerUrl}/notify`
            );

            const body = JSON.stringify({
                gameId,
                message: {
                    type,
                    ...payload
                }
            });

            const response = await fetch(`${workerUrl}/notify`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body,
                signal: AbortSignal.timeout(this.timeout)
            });

            if (!response.ok) {
                const errorText = await response.text();
                logger.error(
                    `[WebSocketNotifier] Worker error ${response.status} for ${type} game ${gameId.substring(0, 12)}: ${errorText}`
                );
                throw new Error(`WebSocket worker returned ${response.status}: ${errorText}`);
            }

            const result = (await response.json()) as NotificationResponse;

            if (result.sentCount === 0) {
                logger.warn(
                    `[WebSocketNotifier] No clients received ${type} for game ${gameId.substring(0, 12)} (no active connections)`
                );
            } else {
                logger.info(
                    `[WebSocketNotifier] Sent ${type} to ${result.sentCount} client(s) for game ${gameId.substring(0, 12)}`
                );
            }
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error(
                `[WebSocketNotifier] Failed to send ${type} for game ${gameId.substring(0, 12)}: ${errorMessage}`
            );
            throw error;
        }
    }

    private getWorkerUrl(): string {
        if (this.workerUrl) return this.workerUrl;

        const useLocalHost = isLocalDevelopment() && !!WEBSOCKET_CONFIG.localHost;
        this.workerUrl = getWorkerHttpUrl(WEBSOCKET_CONFIG, useLocalHost);
        logger.debug(`[WebSocketNotifier] Using worker URL: ${this.workerUrl} (isLocal: ${useLocalHost})`);
        return this.workerUrl;
    }
}

const notifier = new WebSocketNotifier();

export const WebSocketNotifications = {
    gameAction: (gameId: string, seq: number, action: GalactopolyWireAction) =>
        notifier.gameAction(gameId, seq, action),
    gameSnapshot: (
        gameId: string,
        gameState: GalactopolyGameStateData,
        seq: number,
        presentation?: ReduceGalactopolyResult
    ) => notifier.gameSnapshot(gameId, gameState, seq, presentation),
    playerJoined: (gameId: string, game: GameRecord) => notifier.playerJoined(gameId, game),
    gameUpdate: (gameId: string, game: GameRecord) => notifier.gameUpdate(gameId, game),
    playerLeft: (gameId: string, playerId: string, game: GameRecord) => notifier.playerLeft(gameId, playerId, game),
    gameStarted: (gameId: string, gameState: GalactopolyGameStateData) => notifier.gameStarted(gameId, gameState),
    lobbyGameCreated: (game: GameRecord) => notifier.lobbyGameCreated(game),
    lobbyGameUpdated: (game: GameRecord) => notifier.lobbyGameUpdated(game),
    lobbyGameRemoved: (gameId: string) => notifier.lobbyGameRemoved(gameId)
};
