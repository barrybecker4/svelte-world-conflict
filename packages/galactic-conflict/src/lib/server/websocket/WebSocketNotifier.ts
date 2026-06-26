/**
 * Centralized WebSocket notification service for Galactic Conflict
 * Handles notifying connected clients about game updates via the WebSocket worker
 */

import type { GalacticGameStateData, Player } from '$lib/game/entities/gameTypes';
import type { GalacticConflictAction } from '$lib/game/actions/types';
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

/** Payload for player events */
interface PlayerEventPayload {
    player?: Player;
    playerId?: string;
    gameData?: GameRecord;
    gameState?: GalacticGameStateData;
    gameId?: string;
}

const gameNotifier = createGameNotifier<GalacticGameStateData, GalacticConflictAction>({
    config: WEBSOCKET_CONFIG
});

class WebSocketNotifier {
    private readonly timeout = 3000;
    private workerUrl: string | null = null;

    async gameAction(gameId: string, seq: number, action: GalacticConflictAction): Promise<void> {
        await this.withErrorHandling('gameAction', () => gameNotifier.gameAction(gameId, seq, action));
    }

    async gameSnapshot(gameId: string, gameState: GalacticGameStateData, seq: number): Promise<void> {
        await this.withErrorHandling('gameSnapshot', () => gameNotifier.gameSnapshot(gameId, gameState, seq));
    }

    async gameUpdate(gameId: string, gameState: GalacticGameStateData): Promise<void> {
        await this.withErrorHandling('gameUpdate', () =>
            this.send(gameId, 'gameUpdate', { gameId, gameState })
        );
    }

    async playerJoined(gameId: string, player: Player): Promise<void> {
        await this.send(gameId, 'playerJoined', { gameId, player });
    }

    async playerLeft(gameId: string, playerId: string, game: GameRecord): Promise<void> {
        await this.send(gameId, 'playerLeft', { gameId, playerId, gameData: game });
    }

    async gameStarted(gameId: string, gameState: GalacticGameStateData): Promise<void> {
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
            gameIdentifier: 'galactic-conflict',
            config: WEBSOCKET_CONFIG,
            toSummary: game => gameRecordToLobbySummary(game as GameRecord),
            sendLobbyMessage: message =>
                gameNotifier.notify(getLobbyGameId('galactic-conflict'), message as BaseMessage)
        });
    }

    private async withErrorHandling(type: string, fn: () => Promise<void>): Promise<void> {
        try {
            await fn();
        } catch (error) {
            logger.error(
                `[WebSocketNotifier] Failed to send ${type}:`,
                error instanceof Error ? error.message : error
            );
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
    gameAction: (gameId: string, seq: number, action: GalacticConflictAction) =>
        notifier.gameAction(gameId, seq, action),
    gameSnapshot: (gameId: string, gameState: GalacticGameStateData, seq: number) =>
        notifier.gameSnapshot(gameId, gameState, seq),
    gameUpdate: (gameId: string, gameState: GalacticGameStateData) => notifier.gameUpdate(gameId, gameState),
    playerJoined: (gameId: string, player: Player) => notifier.playerJoined(gameId, player),
    playerLeft: (gameId: string, playerId: string, game: GameRecord) => notifier.playerLeft(gameId, playerId, game),
    gameStarted: (gameId: string, gameState: GalacticGameStateData) => notifier.gameStarted(gameId, gameState),
    lobbyGameCreated: (game: GameRecord) => notifier.lobbyGameCreated(game),
    lobbyGameUpdated: (game: GameRecord) => notifier.lobbyGameUpdated(game),
    lobbyGameRemoved: (gameId: string) => notifier.lobbyGameRemoved(gameId)
};
