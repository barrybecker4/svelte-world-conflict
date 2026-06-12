import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { processAllGameTicks } from '$lib/server/processing/processAllGameTicks';
import { processGameTickForGame } from '$lib/server/processing/processGameTickForGame';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ request, platform }) => {
    if (!platform) {
        return json({ error: 'Platform not available' }, { status: 500 });
    }

    try {
        const body = (await request.json().catch(() => ({}))) as { gameId?: string };
        if (body.gameId) {
            const gameStorage = GameStorage.create(platform);
            const result = await processGameTickForGame(body.gameId, gameStorage, Date.now());
            return json({
                success: true,
                processed: 1,
                updated: result.updated ? 1 : 0,
                gameState: result.gameState
            });
        }

        const result = await processAllGameTicks(platform);
        return json({ success: true, ...result });
    } catch (error) {
        logger.error('[process-ticks] Error:', error);
        return json(
            {
                error: 'Failed to process ticks',
                message: error instanceof Error ? error.message : 'Unknown error'
            },
            { status: 500 }
        );
    }
};
