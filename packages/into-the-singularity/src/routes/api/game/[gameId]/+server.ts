/**
 * API route for getting a game by ID
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError } from '$lib/server/api-utils';

export const GET: RequestHandler = async ({ params, platform }) => {
    try {
        if (!platform) {
            return json({ error: 'Platform not available' }, { status: 500 });
        }

        const { gameId } = params;
        
        // Validate gameId format (should start with 'its-')
        if (!gameId.startsWith('its-')) {
            return json({ 
                error: `Invalid game ID format. Expected game ID starting with 'its-', got: ${gameId}` 
            }, { status: 400 });
        }

        const storage = GameStorage.create(platform);
        const game = await storage.getGame(gameId);

        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        // Return game data (will be serialized automatically)
        return json({
            gameId: game.gameId,
            status: game.status,
            players: game.players,
            pendingConfiguration: game.pendingConfiguration,
            createdAt: game.createdAt,
            startedAt: game.startedAt
        });
    } catch (error) {
        return handleApiError(error, 'getting game', { gameId: params.gameId, platform });
    }
};
