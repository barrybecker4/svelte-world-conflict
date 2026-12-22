import type { RequestHandler } from './$types';
import { createHostStartHandler } from 'multiplayer-framework/server';
import { GameStorage } from '#lib/server/GameStorage.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { activateGameFromLobby, canHostStart } from '#lib/game/startFromLobby.js';
import { redactGameForApi } from '#lib/game/redact.js';
import type { GameRecord } from '#lib/game/types.js';

export const POST: RequestHandler = createHostStartHandler<App.Platform, GameRecord>({
    createStorage: platform => GameStorage.create(platform),
    canStart: canHostStart,
    activate: activateGameFromLobby,
    redactGame: (game, slot) => redactGameForApi(game, slot),
    notifyRosterChange: (game, started) => WebSocketNotifications.notifyLobbyRosterChange(game, started),
    handleError: error => handleApiError(error, 'starting game')
});
