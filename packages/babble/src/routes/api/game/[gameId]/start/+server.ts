import type { RequestHandler } from './$types';
import { createHostStartHandler } from 'multiplayer-framework/server';
import { GameStorage } from '#lib/server/GameStorage.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { activateGameFromLobby, canHostStart } from '#lib/game/lobby/startFromLobby.js';
import { redactGameForSlot } from '#lib/game/redact.js';

export const POST: RequestHandler = createHostStartHandler({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    canStart: canHostStart,
    activate: activateGameFromLobby,
    redactGame: (game, slot) => redactGameForSlot(game, slot),
    notifyRosterChange: (game, started) =>
        WebSocketNotifications.notifyLobbyRosterChange(game, started),
    onStarted: async ({ game, platform }) => {
        await GameStatsService.create(platform as App.Platform).recordGameStarted(game);
    },
    handleError: error => handleApiError(error, 'starting game')
});
