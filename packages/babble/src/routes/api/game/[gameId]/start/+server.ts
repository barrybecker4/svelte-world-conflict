import type { RequestHandler } from './$types';
import { createHostStartHandler } from 'multiplayer-framework/server';
import { GameStorage } from '$lib/server/GameStorage';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { activateGameFromLobby, canHostStart } from '$lib/game/lobby/startFromLobby';
import { redactGameForSlot } from '$lib/game/redact';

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
