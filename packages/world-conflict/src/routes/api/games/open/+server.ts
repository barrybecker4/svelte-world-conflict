import type { RequestHandler } from './$types';
import { createStaleOpenGamesHandler } from 'multiplayer-framework/server';
import { GameStorage, type GameRecord } from '#lib/server/storage/GameStorage.js';
import { GAME_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { pendingHost } from '#lib/server/lobby/lobbySummary.js';

function getCreatorName(game: GameRecord): string {
    const humanPlayer = pendingHost(game);
    return humanPlayer?.name || game.players[0]?.name || 'Unknown';
}

function countActivePlayers(game: GameRecord): number {
    const slots = game.pendingConfiguration?.playerSlots || [];
    
    // Count Set (host), AI, and Open slots that have been joined
    let count = 0;
    for (const slot of slots) {
        if (!slot || slot.type === 'Off') continue;
        
        if (slot.type === 'Set' || slot.type === 'AI') {
            count++;
        } else if (slot.type === 'Open') {
            // Check if this open slot has been filled by a human player
            const hasPlayer = game.players.some(p => p.slotIndex === slot.slotIndex);
            if (hasPlayer) count++;
        }
    }
    
    return count;
}

export const GET: RequestHandler = createStaleOpenGamesHandler({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    staleTimeoutMs: GAME_CONSTANTS.STALE_GAME_TIMEOUT_MS,
    loadGames: storage => storage.getGamesByStatus('PENDING'),
    deleteExpired: (storage, gameId) => storage.deleteGame(gameId),
    formatGame: (game, now) => ({
        gameId: game.gameId,
        roomCode: game.roomCode,
        hostSlotIndex: pendingHost(game)?.slotIndex,
        status: game.status,
        creator: getCreatorName(game),
        playerCount: countActivePlayers(game),
        maxPlayers: GAME_CONSTANTS.MAX_PLAYERS,
        createdAt: game.createdAt,
        gameType: game.gameType || 'MULTIPLAYER',
        timeRemaining: Math.max(0, GAME_CONSTANTS.STALE_GAME_TIMEOUT_MS - (now - game.createdAt)),
        pendingConfiguration: game.pendingConfiguration,
        players: game.players
    })
});
