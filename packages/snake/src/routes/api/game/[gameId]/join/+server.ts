import type { RequestHandler } from './$types';
import { createJoinPendingGameHandler } from 'multiplayer-framework/server';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { createPlayer, handleApiError, startGame } from '#lib/server/api/index.js';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';

export const POST: RequestHandler = createJoinPendingGameHandler({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    createPlayer: (playerName, slotIndex) => createPlayer(playerName, slotIndex, false),
    startGame: (gameId, storage) => startGame(gameId, storage as GameStorage),
    notifyRosterChange: (game, started) =>
        WebSocketNotifications.notifyLobbyRosterChange(game, started),
    playerJoined: (gameId, player) => WebSocketNotifications.playerJoined(gameId, player),
    autoStartWhenFull: false,
    handleError: error => handleApiError(error, 'joining game')
});
