/**
 * Start the game loop for a game
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleApiError } from '$lib/server/api-utils';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { startGameLoop } from '$lib/server/game/GameLoopService';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ params, platform }) => {
    try {
        if (!platform) {
            return json({ error: 'Platform not available' }, { status: 500 });
        }

        const gameId = params.gameId;
        if (!gameId) {
            return json({ error: 'Game ID required' }, { status: 400 });
        }

        const storage = GameStorage.create(platform);
        await startGameLoop(gameId, storage);

        logger.info(`[API] Started game loop for game ${gameId}`);
        return json({ success: true, message: 'Game loop started' });
    } catch (error) {
        return handleApiError(error, 'starting game loop', { gameId: params.gameId, platform });
    }
};

