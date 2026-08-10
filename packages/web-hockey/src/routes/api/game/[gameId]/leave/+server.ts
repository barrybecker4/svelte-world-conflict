import type { RequestHandler } from './$types';
import { createLeavePendingGameHandler } from 'multiplayer-framework/server';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';

export const POST: RequestHandler = createLeavePendingGameHandler({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    notifyRosterChange: (game, started) =>
        WebSocketNotifications.notifyLobbyRosterChange(game, started),
    playerLeft: (gameId, playerId, game) =>
        WebSocketNotifications.playerLeft(gameId, playerId, game),
    handleError: error => handleApiError(error, 'leaving game')
});
