import type { RequestHandler } from './$types';
import { createArenaHostStartHandler } from 'multiplayer-framework/server';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError, startGame } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';

export const POST: RequestHandler = createArenaHostStartHandler({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    startGame: (gameId, storage) => startGame(gameId, storage as GameStorage),
    notifyRosterChange: (game, started) =>
        WebSocketNotifications.notifyLobbyRosterChange(game, started),
    handleError: error => handleApiError(error, 'starting game')
});
