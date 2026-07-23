import type { BaseMessage } from 'multiplayer-framework/shared';
import type { TankBattleState, Player } from '$lib/game/entities/gameTypes';
import type { TankBattleAction } from '$lib/game/actions/types';
import {
    createGameNotifier,
    createLobbyNotifier,
    getLobbyChannelId,
    logger,
    notifyLobbyRosterChange,
    shouldUseLocalWebSocketWorker
} from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import type { GameRecord } from '$lib/server/storage/types';
import { gameRecordToLobbySummary } from '$lib/server/lobby/lobbySummary';

const useLocalWorker = shouldUseLocalWebSocketWorker(WEBSOCKET_CONFIG);

const gameNotifier = createGameNotifier<TankBattleState, TankBattleAction>({
    config: WEBSOCKET_CONFIG,
    useLocal: useLocalWorker
});

class WebSocketNotifier {
    async gameSnapshot(gameId: string, gameState: TankBattleState, seq: number): Promise<void> {
        await this.withErrorHandling('gameSnapshot', () => gameNotifier.gameSnapshot(gameId, gameState, seq));
    }

    async gameAction(gameId: string, seq: number, action: TankBattleAction): Promise<void> {
        await this.withErrorHandling('gameAction', () => gameNotifier.gameAction(gameId, seq, action));
    }

    async gameUpdate(gameId: string, gameState: TankBattleState): Promise<void> {
        await this.withErrorHandling('gameUpdate', () => gameNotifier.gameUpdate(gameId, gameState));
    }

    async playerJoined(gameId: string, player: Player): Promise<void> {
        await this.withErrorHandling('playerJoined', () =>
            gameNotifier.notify(gameId, {
                type: 'playerJoined',
                gameId,
                player,
                timestamp: Date.now()
            } as BaseMessage)
        );
    }

    async playerLeft(gameId: string, playerId: string, game: unknown): Promise<void> {
        await gameNotifier.notify(gameId, {
            type: 'playerLeft',
            gameId,
            playerId,
            gameData: game,
            timestamp: Date.now()
        } as BaseMessage);
    }

    async gameStarted(gameId: string, gameState: TankBattleState): Promise<void> {
        await this.withErrorHandling('gameStarted', () => gameNotifier.gameStarted(gameId, gameState));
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

    async notifyLobbyRosterChange(game: GameRecord, started: boolean): Promise<void> {
        const lobby = this.getLobbyNotifier();
        const state = game.gameState;
        if (!state) {
            if (started) {
                await lobby.lobbyGameRemoved(game.gameId);
            } else {
                await lobby.lobbyGameUpdated(game);
            }
            return;
        }
        await notifyLobbyRosterChange({
            gameId: game.gameId,
            gameState: state,
            started,
            gameNotifier: {
                gameUpdate: (gameId, gameState) => gameNotifier.gameUpdate(gameId, gameState),
                gameStarted: (gameId, gameState) => gameNotifier.gameStarted(gameId, gameState)
            },
            lobbyNotifier: {
                lobbyGameUpdated: async () => lobby.lobbyGameUpdated(game),
                lobbyGameRemoved: id => lobby.lobbyGameRemoved(id)
            }
        });
    }

    private getLobbyNotifier() {
        return createLobbyNotifier({
            gameIdentifier: 'tank-battle',
            config: WEBSOCKET_CONFIG,
            useLocal: useLocalWorker,
            toSummary: game => gameRecordToLobbySummary(game as GameRecord),
            sendLobbyMessage: message => gameNotifier.notify(getLobbyChannelId('tank-battle'), message as BaseMessage)
        });
    }

    private async withErrorHandling(type: string, fn: () => Promise<void>): Promise<void> {
        try {
            await fn();
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error(`[WebSocketNotifier] Failed to send ${type}: ${errorMessage}`);
            throw error;
        }
    }
}

const notifier = new WebSocketNotifier();

export const WebSocketNotifications = {
    gameSnapshot: (gameId: string, gameState: TankBattleState, seq: number) =>
        notifier.gameSnapshot(gameId, gameState, seq),
    gameAction: (gameId: string, seq: number, action: TankBattleAction) => notifier.gameAction(gameId, seq, action),
    gameUpdate: (gameId: string, gameState: TankBattleState) => notifier.gameUpdate(gameId, gameState),
    playerJoined: (gameId: string, player: Player) => notifier.playerJoined(gameId, player),
    playerLeft: (gameId: string, playerId: string, game: unknown) => notifier.playerLeft(gameId, playerId, game),
    gameStarted: (gameId: string, gameState: TankBattleState) => notifier.gameStarted(gameId, gameState),
    lobbyGameCreated: (game: GameRecord) => notifier.lobbyGameCreated(game),
    lobbyGameUpdated: (game: GameRecord) => notifier.lobbyGameUpdated(game),
    lobbyGameRemoved: (gameId: string) => notifier.lobbyGameRemoved(gameId),
    notifyLobbyRosterChange: (game: GameRecord, started: boolean) =>
        notifier.notifyLobbyRosterChange(game, started)
};
