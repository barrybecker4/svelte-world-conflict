import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { processAllGameTicks } from '$lib/server/processing/processAllGameTicks';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ platform }) => {
    if (!platform) {
        return json({ error: 'Platform not available' }, { status: 500 });
    }

    try {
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
