import type { RequestHandler } from './$types';
import { createArenaHostStartHandler } from 'multiplayer-framework/server';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { handleApiError, startGame } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';
import { canStartWebHockeyGame } from '#lib/game/rematch.js';

export const POST: RequestHandler = createArenaHostStartHandler({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    startGame: (_gameId, storage, game) => startGame(game, storage as GameStorage),
    notifyRosterChange: (game, started) =>
        WebSocketNotifications.notifyLobbyRosterChange(game, started),
    handleError: error => handleApiError(error, 'starting game'),
    canStartGame: (game, playerSlotIndex) => canStartWebHockeyGame(game, playerSlotIndex)
});
