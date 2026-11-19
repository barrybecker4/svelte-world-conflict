import type { RequestHandler } from './$types';
import { createStaleOpenGamesHandler } from 'multiplayer-framework/server';
import { GameStorage, type GameRecord } from '#lib/server/storage/GameStorage.js';
import { GAME_CONSTANTS } from '#lib/game/constants/gameConstants.js';

function getCreatorName(game: GameRecord): string {
    const humanPlayer = game.players.find(p => !p.isAI);
    return humanPlayer?.name || game.players[0]?.name || 'Unknown';
}

export const GET: RequestHandler = createStaleOpenGamesHandler({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    staleTimeoutMs: GAME_CONSTANTS.STALE_GAME_TIMEOUT_MS,
    loadGames: storage => storage.getGamesByStatus('PENDING'),
    deleteExpired: (storage, gameId) => storage.deleteGame(gameId),
    formatGame: (game, now) => ({
        gameId: game.gameId,
        status: game.status,
        creator: getCreatorName(game),
        playerCount: game.players.length,
        maxPlayers: GAME_CONSTANTS.MAX_PLAYERS,
        createdAt: game.createdAt,
        gameType: game.gameType || 'MULTIPLAYER',
        timeRemaining: Math.max(0, GAME_CONSTANTS.STALE_GAME_TIMEOUT_MS - (now - game.createdAt)),
        pendingConfiguration: game.pendingConfiguration,
        players: game.players
    })
});
