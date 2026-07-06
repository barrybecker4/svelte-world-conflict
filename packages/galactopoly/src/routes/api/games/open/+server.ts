/**
 * Get open games (games with available slots)
 * REST convention: plural nouns for resource collections
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import type { GameRecord } from '$lib/server/storage/types';
import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';
import { logger } from 'multiplayer-framework/shared';

export const GET: RequestHandler = async ({ platform }) => {
    if (!platform?.env?.GALACTOPOLY_KV) {
        return json(
            {
                error: 'GALACTOPOLY_KV is not available. In local dev, run `npm run dev:wrangler` from packages/galactopoly.'
            },
            { status: 500 }
        );
    }

    const gameStorage = GameStorage.create(platform);

    try {
        const openGames = await gameStorage.getOpenGames();

        const now = Date.now();
        const validGames = openGames.filter(game => now - game.createdAt < GALACTOPOLY_CONSTANTS.STALE_GAME_TIMEOUT_MS);
        const expiredGames = openGames.filter(
            game => now - game.createdAt >= GALACTOPOLY_CONSTANTS.STALE_GAME_TIMEOUT_MS
        );

        // Clean up expired games from storage (helps keep storage clean)
        cleanupOldGames(expiredGames, gameStorage);

        const formattedGames = validGames.map(game => ({
            gameId: game.gameId,
            status: game.status,
            creator: getCreatorName(game),
            playerCount: game.players.length,
            maxPlayers:
                game.pendingConfiguration?.playerSlots?.filter(s => s.type !== 'Disabled').length ??
                GALACTOPOLY_CONSTANTS.MAX_PLAYERS,
            createdAt: game.createdAt,
            gameType: game.gameType || 'MULTIPLAYER',
            pendingConfiguration: game.pendingConfiguration,
            players: game.players
        }));

        return json(formattedGames);
    } catch (error) {
        logger.error('Failed to get open games:', error);
        return json({ error: 'Failed to load games' }, { status: 500 });
    }
};

/**
 * Find the creator (first human player) of a game
 */
function getCreatorName(game: GameRecord): string {
    // The creator is the first human player (non-AI) in the game
    const humanPlayer = game.players.find(p => !p.isAI);
    return humanPlayer?.name || game.players[0]?.name || 'Unknown';
}

/**
 * Clean up expired games from storage (helps keep storage clean)
 */
async function cleanupOldGames(expiredGames: GameRecord[], gameStorage: GameStorage) {
    if (expiredGames.length > 0) {
        logger.debug(`Cleaning up ${expiredGames.length} expired Galactopoly games from storage`);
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
