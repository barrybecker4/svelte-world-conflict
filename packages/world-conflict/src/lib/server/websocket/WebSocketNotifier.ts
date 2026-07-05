import type { Player, GameStateData } from '$lib/game/state/GameState';
import type { GameRecord } from '../storage/GameStorage';
import type { WorldConflictAction } from '$lib/game/actions/types';
import {
    createGameNotifier,
    createLobbyNotifier,
    getLobbyGameId,
    getWorkerHttpUrl,
    isLocalDevelopment,
    logger,
    type BaseMessage
} from 'multiplayer-framework/shared';
import type { NotificationResponse } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import { gameRecordToLobbySummary } from '$lib/server/lobby/lobbySummary';

/** Payload for player events */
interface PlayerEventPayload {
    player?: Player;
    playerId?: string;
    gameData: GameRecord;
}

/** Payload for game lifecycle events */
interface GameEventPayload {
    gameData: GameRecord;
    winner?: Player;
}

type NotificationPayload = PlayerEventPayload | GameEventPayload;

const gameNotifier = createGameNotifier<GameStateData, WorldConflictAction>({
    config: WEBSOCKET_CONFIG
});

/**
 * Notifies WebSocket clients via createGameNotifier (action-sync) and custom lifecycle payloads.
 */
class WebSocketNotifier {
    private readonly timeout = 3000;
    private workerUrl: string | null = null;

    async gameAction(gameId: string, seq: number, action: WorldConflictAction): Promise<void> {
        await this.withErrorHandling('gameAction', () => gameNotifier.gameAction(gameId, seq, action));
    }

    async gameSnapshot(gameId: string, gameState: GameStateData, seq: number): Promise<void> {
        await this.withErrorHandling('gameSnapshot', () => gameNotifier.gameSnapshot(gameId, gameState, seq));
    }

    async playerJoined(gameId: string, player: Player, game: GameRecord): Promise<void> {
        await this.send(gameId, 'playerJoined', { player, gameData: game });
    }

    async gameUpdate(gameId: string, game: GameRecord): Promise<void> {
        await this.send(gameId, 'gameUpdate', { gameData: game });
    }

    async playerLeft(gameId: string, playerId: string, game: GameRecord): Promise<void> {
        await this.send(gameId, 'playerLeft', { playerId, gameData: game });
    }

    async gameStarted(gameId: string, game: GameRecord): Promise<void> {
        await this.send(gameId, 'gameStarted', { gameData: game });
    }

    async gameEnded(gameId: string, game: GameRecord, winner?: Player): Promise<void> {
        await this.send(gameId, 'gameEnded', { gameData: game, winner });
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
            gameIdentifier: 'world-conflict',
            config: WEBSOCKET_CONFIG,
            toSummary: game => gameRecordToLobbySummary(game as GameRecord),
            sendLobbyMessage: message =>
                gameNotifier.notify(getLobbyGameId('world-conflict'), message as BaseMessage)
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
        }
    }

    private async send(gameId: string, type: string, payload: NotificationPayload): Promise<void> {
        try {
            logger.debug(`WebSocket notify: ${type} for game ${gameId}`);

            const body = JSON.stringify({
                gameId,
                message: {
                    type,
                    gameState: payload,
                    timestamp: Date.now()
                }
            });

            const workerUrl = this.getWorkerUrl();
            const response = await fetch(`${workerUrl}/notify`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body,
                signal: AbortSignal.timeout(this.timeout)
            });

            if (!response.ok) {
                const errorText = await response.text();
                logger.error(`WebSocket worker error: ${response.status} - ${errorText}`);
                return;
            }

            const result = (await response.json()) as NotificationResponse;
            if (result.sentCount === 0) {
                logger.debug(`No clients received ${type} for game ${gameId}`);
            }
        } catch (error) {
            logger.error('WebSocket notification failed:', error instanceof Error ? error.message : error);
        }
    }

    private getWorkerUrl(): string {
        if (this.workerUrl) return this.workerUrl;
        const useLocalHost = isLocalDevelopment() && !!WEBSOCKET_CONFIG.localHost;
        this.workerUrl = getWorkerHttpUrl(WEBSOCKET_CONFIG, useLocalHost);
        return this.workerUrl;
    }
}

const notifier = new WebSocketNotifier();

export const WebSocketNotifications = {
    gameAction: (gameId: string, seq: number, action: WorldConflictAction) =>
        notifier.gameAction(gameId, seq, action),
    gameSnapshot: (gameId: string, gameState: GameStateData, seq: number) =>
        notifier.gameSnapshot(gameId, gameState, seq),
    playerJoined: (gameId: string, player: Player, game: GameRecord) => notifier.playerJoined(gameId, player, game),
    gameUpdate: (gameId: string, game: GameRecord) => notifier.gameUpdate(gameId, game),
    playerLeft: (gameId: string, playerId: string, game: GameRecord) => notifier.playerLeft(gameId, playerId, game),
    gameStarted: (gameId: string, game: GameRecord) => notifier.gameStarted(gameId, game),
    gameEnded: (gameId: string, game: GameRecord, winner?: Player) => notifier.gameEnded(gameId, game, winner),
    lobbyGameCreated: (game: GameRecord) => notifier.lobbyGameCreated(game),
    lobbyGameUpdated: (game: GameRecord) => notifier.lobbyGameUpdated(game),
    lobbyGameRemoved: (gameId: string) => notifier.lobbyGameRemoved(gameId)
};
