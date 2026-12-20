import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { handleApiError, generateGameId } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';
import { activateWorldConflictRematch, createRematchRecord } from '#lib/game/rematch.js';
import type { GameRecord } from '#lib/server/storage/types.js';
import { createRematchRouteKit } from 'multiplayer-framework/server';

function rematchStorage(platform: App.Platform) {
    const storage = GameStorage.create(platform);
    return {
        loadGame: (gameId: string) => storage.loadGame(gameId),
        saveGame: (game: GameRecord, expectedLastUpdateAt?: number) => storage.saveGame(game, expectedLastUpdateAt)
    };
}

export const worldConflictRematchRoutes = createRematchRouteKit<App.Platform, GameRecord>({
    createStorage: rematchStorage,
    generateGameId,
    createRematchRecord,
    redactGame: game => game,
    activate: game => {
        activateWorldConflictRematch(game);
    },
    activateInPlace: true,
    onCreated: async ({ rematchGame, platform }) => {
        await GameStatsService.create(platform).recordGameStarted();
        if (rematchGame.status === 'PENDING') {
            await WebSocketNotifications.lobbyGameCreated(rematchGame);
        }
        if (rematchGame.status === 'ACTIVE') {
            await WebSocketNotifications.gameStarted(rematchGame.gameId, rematchGame);
            await WebSocketNotifications.gameSnapshot(
                rematchGame.gameId,
                rematchGame.worldConflictState,
                rematchGame.worldConflictState.actionSeq ?? 0
            );
            await WebSocketNotifications.gameUpdate(rematchGame.gameId, rematchGame);
        }
    },
    notifySourceUpdated: game => WebSocketNotifications.gameUpdate(game.gameId, game),
    notifyRosterChange: async (game, started) => {
        if (started) {
            await WebSocketNotifications.lobbyGameRemoved(game.gameId);
            await WebSocketNotifications.gameStarted(game.gameId, game);
            await WebSocketNotifications.gameSnapshot(
                game.gameId,
                game.worldConflictState,
                game.worldConflictState.actionSeq ?? 0
            );
            await WebSocketNotifications.gameUpdate(game.gameId, game);
            return;
        }
        await WebSocketNotifications.notifyLobbyRosterChange(game, false);
    },
    handleError: (error, operation) => handleApiError(error, operation)
});
