import type { RequestHandler } from './$types';
import { createArenaPendingDisconnectPlayerEventHandler } from 'multiplayer-framework/server';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';

export const POST: RequestHandler = createArenaPendingDisconnectPlayerEventHandler({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    notifyLobbyRosterChange: (game, started) => WebSocketNotifications.notifyLobbyRosterChange(game, started),
    playerLeft: (gameId, playerId, game) => WebSocketNotifications.playerLeft(gameId, playerId, game),
    onAbandoned: WebSocketNotifications.notifyLobbyClosed,
    handleError: error => handleApiError(error, 'player-event disconnect')
});
