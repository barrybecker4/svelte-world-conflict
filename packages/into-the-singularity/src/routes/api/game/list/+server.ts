/**
 * API route for listing open games
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { logger } from 'multiplayer-framework/shared';

export const GET: RequestHandler = async ({ platform }) => {
    try {
        if (!platform) {
            return json({ error: 'Platform not available' }, { status: 500 });
        }

        const storage = GameStorage.create(platform);
        const games = await storage.listOpenGames();

        // Return minimal game info for listing
        const gameList = games.map(game => ({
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
