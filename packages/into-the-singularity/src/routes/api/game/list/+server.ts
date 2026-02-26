/**
 * API route for listing open games
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import type { GameRecord } from '$lib/game/types';
import { handleApiError, requirePlatform } from '$lib/server/api-utils';
import { logger } from 'multiplayer-framework/shared';
import { STALE_GAME_TIMEOUT_MS } from '$lib/game/constants';

export const GET: RequestHandler = async ({ platform }) => {
    try {
        const validPlatform = requirePlatform(platform);

        const storage = GameStorage.create(validPlatform);
        const allGames = await storage.listOpenGames();
        const now = Date.now();
        const validGames = filterGamesByStaleness(allGames, now, true);
        const expiredGames = filterGamesByStaleness(allGames, now, false);
        cleanupOldGames(expiredGames, storage);
        const gameList = validGames.map(game => mapGameToListEntry(game));
        return json({ games: gameList });
    } catch (error) {
        return handleApiError(error, 'listing games', { platform });
    }
};

function filterGamesByStaleness(
    games: GameRecord[],
    now: number,
    keepValid: boolean
): GameRecord[] {
    return games.filter(game => {
        const isWithinStale = now - game.createdAt < STALE_GAME_TIMEOUT_MS;
        return keepValid ? isWithinStale : !isWithinStale;
    });
}

function mapGameToListEntry(game: GameRecord): Record<string, unknown> {
    const config = game.gameState?.config;
    const maxPlayersFromConfig = config?.maxPlayers ?? 100;
    const slots = game.pendingConfiguration?.playerSlots;
    const maxPlayers = slots?.length ?? maxPlayersFromConfig;
    return {
        gameId: game.gameId,
        status: game.status,
        playerCount: game.players.length,
        maxPlayers,
        createdAt: game.createdAt,
        pendingConfiguration: game.pendingConfiguration,
        players: game.players
    };
}

async function cleanupOldGames(expiredGames: GameRecord[], gameStorage: GameStorage): Promise<void> {
    for (const expiredGame of expiredGames) {
        try {
            await gameStorage.deleteGame(expiredGame.gameId);
        } catch (error) {
            logger.error(`Failed to delete expired game ${expiredGame.gameId}:`, error);
        }
    }
}
