import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { handleApiError, generateGameId } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';
import { activateGalactopolyRematch, createRematchRecord } from '#lib/game/rematch.js';
import type { GameRecord } from '#lib/game/entities/gameTypes.js';
import { createRematchRouteKit } from 'multiplayer-framework/server';

function rematchStorage(platform: App.Platform) {
    const storage = GameStorage.create(platform);
    return {
        loadGame: (gameId: string) => storage.loadGame(gameId),
        saveGame: async (game: GameRecord, expectedLastUpdateAt?: number) => {
            if (game.status === 'ACTIVE' || game.status === 'COMPLETED') {
                await storage.saveGameStrong(game, expectedLastUpdateAt);
                return;
            }
            await storage.saveGame(game);
        }
    };
}

export const galactopolyRematchRoutes = createRematchRouteKit<App.Platform, GameRecord>({
    createStorage: rematchStorage,
    generateGameId,
    createRematchRecord,
    redactGame: game => game,
    activate: game => {
        activateGalactopolyRematch(game);
    },
    activateInPlace: true,
    onCreated: async ({ rematchGame, platform }) => {
        await GameStatsService.create(platform).recordGameStarted();
        if (rematchGame.status === 'PENDING') {
            await WebSocketNotifications.lobbyGameCreated(rematchGame);
        }
        if (rematchGame.status === 'ACTIVE' && rematchGame.gameState) {
            await WebSocketNotifications.gameStarted(rematchGame.gameId, rematchGame.gameState);
            await WebSocketNotifications.gameUpdate(rematchGame.gameId, rematchGame);
        }
    },
    notifySourceUpdated: game => WebSocketNotifications.gameUpdate(game.gameId, game),
    notifyRosterChange: async (game, started) => {
        if (started && game.gameState) {
            await WebSocketNotifications.lobbyGameRemoved(game.gameId);
            await WebSocketNotifications.gameStarted(game.gameId, game.gameState);
            await WebSocketNotifications.gameUpdate(game.gameId, game);
            return;
        }
        await WebSocketNotifications.notifyLobbyRosterChange(game, false);
    },
    handleError: (error, operation) => handleApiError(error, operation)
});
