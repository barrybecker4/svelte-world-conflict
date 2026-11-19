import type { RequestHandler } from './$types';
import { createHostStartHandler } from 'multiplayer-framework/server';
import { GameStorage } from '#lib/server/GameStorage.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { activateGameFromLobby, isLobbyReadyToStart } from '#lib/game/startFromLobby.js';
import { redactGameForApi } from '#lib/game/redact.js';

export const POST: RequestHandler = createHostStartHandler({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    canStart: isLobbyReadyToStart,
    activate: activateGameFromLobby,
    redactGame: (game, slot) => redactGameForApi(game, slot),
    notifyRosterChange: (game, started) =>
        WebSocketNotifications.notifyLobbyRosterChange(game, started),
    notReadyError: 'Waiting for all players to join before the game can start',
    handleError: error => handleApiError(error, 'starting game')
});
