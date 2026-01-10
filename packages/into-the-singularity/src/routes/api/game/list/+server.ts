/**
 * API route for listing open games
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import type { GameRecord } from '$lib/game/types';
import { handleApiError } from '$lib/server/api-utils';
import { logger } from 'multiplayer-framework/shared';
import { STALE_GAME_TIMEOUT_MS } from '$lib/game/constants';

export const GET: RequestHandler = async ({ platform }) => {
    try {
        if (!platform) {
            return json({ error: 'Platform not available' }, { status: 500 });
        }

        const storage = GameStorage.create(platform);
        const games = await storage.listOpenGames();

        const now = Date.now();
        const validGames = games.filter(game => now - game.createdAt < STALE_GAME_TIMEOUT_MS);
        const expiredGames = games.filter(game => now - game.createdAt >= STALE_GAME_TIMEOUT_MS);

        // Clean up expired games from storage (helps keep storage clean)
        cleanupOldGames(expiredGames, storage);

        // Return minimal game info for listing
        const gameList = validGames.map(game => ({
            gameId: game.gameId,
            status: game.status,
            playerCount: game.players.length,
            maxPlayers: game.pendingConfiguration?.playerSlots?.length || game.gameState?.config.maxPlayers || 100,
            createdAt: game.createdAt,
            gameName: game.pendingConfiguration?.settings?.gameName || game.gameState?.config.gameName || 'Untitled Game',
            pendingConfiguration: game.pendingConfiguration,
            players: game.players
        }));

        return json({ games: gameList });
    } catch (error) {
        return handleApiError(error, 'listing games', { platform });
    }
};

/**
 * Clean up expired games from storage (helps keep storage clean)
 */
async function cleanupOldGames(expiredGames: GameRecord[], gameStorage: GameStorage) {
    if (expiredGames.length > 0) {
        logger.debug(`Cleaning up ${expiredGames.length} expired Into the Singularity games from storage`);
        for (const expiredGame of expiredGames) {
            try {
                await gameStorage.deleteGame(expiredGame.gameId);
                logger.debug(`Deleted expired game: ${expiredGame.gameId}`);
            } catch (error) {
                logger.error(`Failed to delete expired game ${expiredGame.gameId}:`, error);
            }
        }
    }
}
