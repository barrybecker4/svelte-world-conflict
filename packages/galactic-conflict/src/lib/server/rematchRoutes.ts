import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { handleApiError, generateGameId, activatePendingGame, notifyPendingTransition } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';
import { createRematchRecord } from '#lib/game/rematch.js';
import type { GameRecord } from '#lib/server/storage/types.js';
import { createRematchRouteKit } from 'multiplayer-framework/server';

export const galacticConflictRematchRoutes = createRematchRouteKit<App.Platform, GameRecord>({
    createStorage: platform => GameStorage.create(platform),
    generateGameId,
    createRematchRecord,
    redactGame: game => game,
    activate: activatePendingGame,
    onCreated: async ({ rematchGame, platform }) => {
        await GameStatsService.create(platform).recordGameStarted(rematchGame);
        if (rematchGame.status === 'PENDING') {
            await WebSocketNotifications.lobbyGameCreated(rematchGame);
        }
        if (rematchGame.status === 'ACTIVE' && rematchGame.gameState) {
            await WebSocketNotifications.gameStarted(rematchGame.gameId, rematchGame.gameState);
            await WebSocketNotifications.gameUpdate(rematchGame.gameId, rematchGame.gameState);
        }
    },
    notifySourceUpdated: async () => {
        // rematchGameId lives on the GameRecord; clients poll GET while the overlay is open.
    },
    notifyRosterChange: notifyPendingTransition,
    handleError: (error, operation) => handleApiError(error, operation)
});
