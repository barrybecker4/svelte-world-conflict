import type { RequestHandler } from './$types';
import { createHostStartHandler } from 'multiplayer-framework/server';
import { GameStorage } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { activateGameFromLobby, canHostStart } from '$lib/game/lifecycle/startFromLobby';
import { redactGameForApi } from '$lib/game/wire/redact';

export const POST: RequestHandler = createHostStartHandler({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    canStart: canHostStart,
    activate: activateGameFromLobby,
    redactGame: (game, slot) => redactGameForApi(game, slot),
    notifyRosterChange: (game, started) =>
        WebSocketNotifications.notifyLobbyRosterChange(game, started),
    handleError: error => handleApiError(error, 'starting game')
});
