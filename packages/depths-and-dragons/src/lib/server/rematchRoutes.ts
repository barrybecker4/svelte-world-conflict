import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { handleApiError, generateGameId } from '#lib/server/api-utils.js';
import { WebSocketNotifications, wsNotifyEnv } from '#lib/server/websocket/WebSocketNotifier.js';
import { createRematchRecord } from '#lib/game/rematch.js';
import type { GameRecord } from '#lib/roomTypes.js';
import { createRematchRouteKit } from 'multiplayer-framework/server';

let rematchPlatform: App.Platform | undefined;

function rematchStorage(platform: App.Platform) {
    rematchPlatform = platform;
    const storage = GameStorage.create(platform);
    return {
        loadGame: (gameId: string) => storage.loadGame(gameId),
        saveGame: (game: GameRecord, expectedLastUpdateAt?: number) => storage.saveGame(game, expectedLastUpdateAt)
    };
}

export const dndRematchRoutes = createRematchRouteKit<App.Platform, GameRecord>({
    createStorage: rematchStorage,
    generateGameId,
    createRematchRecord,
    redactGame: game => game,
    activate: () => {
        // Character setup is required; host starts from the rematch lobby.
    },
    activateInPlace: true,
    onCreated: async ({ rematchGame, platform }) => {
        rematchPlatform = platform;
        await GameStatsService.create(platform).recordGameStarted(rematchGame);
        if (rematchGame.status === 'PENDING') {
            await WebSocketNotifications.lobbyGameCreated(rematchGame, wsNotifyEnv(platform));
        }
    },
    notifySourceUpdated: game => WebSocketNotifications.gameUpdate(game, wsNotifyEnv(rematchPlatform)),
    notifyRosterChange: async (game, started) => {
        const env = wsNotifyEnv(rematchPlatform);
        if (started) {
            await WebSocketNotifications.lobbyGameRemoved(game.gameId, env);
            await WebSocketNotifications.gameStarted(game, env);
            await WebSocketNotifications.gameUpdate(game, env);
            return;
        }
        await WebSocketNotifications.lobbyGameUpdated(game, env);
        await WebSocketNotifications.gameUpdate(game, env);
    },
    handleError: (error, operation) => handleApiError(error, operation)
});
