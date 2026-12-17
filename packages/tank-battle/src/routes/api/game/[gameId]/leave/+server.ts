import type { RequestHandler } from './$types';
import { createLeavePendingGameHandler } from 'multiplayer-framework/server';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';
import type { GameRecord } from '#lib/server/storage/types.js';

function isAbandonedWaitingRoom(game: GameRecord): boolean {
    return game.status === 'PENDING' && !game.players.some(p => !p.isAI);
}

export const POST: RequestHandler = createLeavePendingGameHandler({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    notifyRosterChange: (game, started) => WebSocketNotifications.notifyLobbyRosterChange(game, started),
    playerLeft: (gameId, playerId, game) => WebSocketNotifications.playerLeft(gameId, playerId, game),
    isAbandoned: isAbandonedWaitingRoom,
    onAbandoned: gameId => WebSocketNotifications.lobbyGameRemoved(gameId),
    handleError: error => handleApiError(error, 'leaving game')
});
