import type { TankBattleState, Player } from '$lib/game/entities/gameTypes';
import { createLobbyNotifier, getWorkerHttpUrl, getLobbyGameId, logger } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import type { GameRecord } from '$lib/server/storage/types';
import { gameRecordToLobbySummary } from '$lib/server/lobby/lobbySummary';

class WebSocketNotifier {
    private readonly timeout = 3000;
    private workerUrl: string | null = null;

    async gameUpdate(gameId: string, gameState: TankBattleState): Promise<void> {
        await this.send(gameId, 'gameUpdate', { gameId, gameState });
    }

    async playerJoined(gameId: string, player: Player): Promise<void> {
        await this.send(gameId, 'playerJoined', { gameId, player });
    }

    async playerLeft(gameId: string, playerId: string, game: unknown): Promise<void> {
        await this.send(gameId, 'playerLeft', { gameId, playerId, gameData: game });
    }

    async gameStarted(gameId: string, gameState: TankBattleState): Promise<void> {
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
            gameIdentifier: 'tank-battle',
            config: WEBSOCKET_CONFIG,
            toSummary: game => gameRecordToLobbySummary(game as GameRecord),
            sendLobbyMessage: message =>
                this.send(
                    getLobbyGameId('tank-battle'),
                    'lobbyUpdate',
                    message as unknown as Record<string, unknown>
                )
        });
    }

    private async send(gameId: string, type: string, payload: Record<string, unknown>): Promise<void> {
        try {
            const workerUrl = this.getWorkerUrl();
            const response = await fetch(`${workerUrl}/notify`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ gameId, message: { type, ...payload } }),
                signal: AbortSignal.timeout(this.timeout)
            });

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`WebSocket worker returned ${response.status}: ${errorText}`);
            }
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error(`[WebSocketNotifier] Failed to send ${type}: ${errorMessage}`);
            throw error;
        }
    }

    private getWorkerUrl(): string {
        if (this.workerUrl) return this.workerUrl;
        const isLocal = import.meta.env.DEV ?? false;
        this.workerUrl = getWorkerHttpUrl(WEBSOCKET_CONFIG, isLocal);
        return this.workerUrl;
    }
}

const notifier = new WebSocketNotifier();

export const WebSocketNotifications = {
    gameUpdate: (gameId: string, gameState: TankBattleState) => notifier.gameUpdate(gameId, gameState),
    playerJoined: (gameId: string, player: Player) => notifier.playerJoined(gameId, player),
    playerLeft: (gameId: string, playerId: string, game: unknown) => notifier.playerLeft(gameId, playerId, game),
    gameStarted: (gameId: string, gameState: TankBattleState) => notifier.gameStarted(gameId, gameState),
    lobbyGameCreated: (game: GameRecord) => notifier.lobbyGameCreated(game),
    lobbyGameUpdated: (game: GameRecord) => notifier.lobbyGameUpdated(game),
    lobbyGameRemoved: (gameId: string) => notifier.lobbyGameRemoved(gameId)
};
