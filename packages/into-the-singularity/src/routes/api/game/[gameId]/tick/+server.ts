/**
 * Process a game tick (for testing or manual triggering)
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleApiError } from '$lib/server/api-utils';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { processGameTick } from '$lib/server/game/GameLoopService';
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
        const stateChanged = await processGameTick(gameId, storage);

        return json({ 
            success: true, 
            stateChanged,
            message: stateChanged ? 'Tick processed, state updated' : 'Tick processed, no changes'
        });
    } catch (error) {
        return handleApiError(error, 'processing game tick', { gameId: params.gameId, platform });
    }
};

