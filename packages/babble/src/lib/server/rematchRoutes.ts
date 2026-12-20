import { GameStorage } from '#lib/server/GameStorage.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { handleApiError, generateGameId } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { createRematchRecord, resetBabbleForRematch } from '#lib/game/rematch.js';
import { activateGameFromLobby } from '#lib/game/lobby/startFromLobby.js';
import { redactGameForSlot } from '#lib/game/redact.js';
import type { GameRecord } from '#lib/game/types.js';
import { createRematchRouteKit, isNamedSeatRosterReady } from 'multiplayer-framework/server';

export const babbleRematchRoutes = createRematchRouteKit<App.Platform, GameRecord>({
    createStorage: platform => GameStorage.create(platform),
    generateGameId,
    createRematchRecord,
    redactGame: (game, slot) => redactGameForSlot(game, slot ?? null),
    activate: (game, now) => {
        if (!isNamedSeatRosterReady(game)) return;
        resetBabbleForRematch(game);
        activateGameFromLobby(game, now);
    },
    activateInPlace: true,
    onCreated: async ({ rematchGame, platform }) => {
        await GameStatsService.create(platform).recordGameStarted(rematchGame);
        if (rematchGame.status === 'PENDING') {
            await WebSocketNotifications.lobbyGameCreated(rematchGame);
        }
        if (rematchGame.status === 'ACTIVE') {
            await WebSocketNotifications.gameStarted(rematchGame);
            await WebSocketNotifications.gameUpdate(rematchGame);
        }
    },
    notifySourceUpdated: game => WebSocketNotifications.gameUpdate(game),
    notifyRosterChange: (game, started) => WebSocketNotifications.notifyLobbyRosterChange(game, started),
    handleError: (error, operation) => handleApiError(error, operation)
});
