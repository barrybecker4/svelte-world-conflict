/**
 * Process ticks for all active games
 * This endpoint should be called periodically (e.g., via cron or scheduled events)
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleApiError, requirePlatform } from '$lib/server/api-utils';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { processAllTicks } from '$lib/server/game/GameLoopService';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ platform }) => {
    try {
        const validPlatform = requirePlatform(platform);

        const storage = GameStorage.create(validPlatform);
        await processAllTicks(storage);

        return json({ success: true, message: 'Processed ticks for all active games' });
    } catch (error) {
        return handleApiError(error, 'processing all game ticks', { platform });
    }
};
