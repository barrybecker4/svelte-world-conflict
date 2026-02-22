/**
 * API route for getting game state
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import {
    getHumanPlayerIds,
    handleApiError,
    requirePlatform,
    serializeGameStateForResponse
} from '$lib/server/api-utils';

export const GET: RequestHandler = async ({ params, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);

        const { gameId } = params;
        const storage = GameStorage.create(validPlatform);
        const game = await storage.getGame(gameId);

        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        if (!game.gameState) {
            return json({ error: 'Game state not initialized' }, { status: 500 });
        }

        const humanPlayerIds = getHumanPlayerIds(game);
        return json({
            gameId,
            status: game.status,
            gameState: serializeGameStateForResponse(
                game.gameState,
                humanPlayerIds.size > 0 ? humanPlayerIds : undefined
            ),
            players: game.players
        });
    } catch (error) {
        return handleApiError(error, 'getting game state', { gameId: params.gameId, platform });
    }
};
