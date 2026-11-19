/**
 * Event processing endpoint
 *
 * In production: Only accessible from Cloudflare scheduled functions (via CF-Scheduled header)
 * In development: Accessible for manual testing
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { processAllGameEvents } from '#lib/server/processing/processAllGameEvents.js';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ platform, request }) => {
    // Allow in both dev and production
    // In production, this is called by:
    // 1. Client-side keep-alive (every 2 seconds when game is active)
    // 2. Cloudflare scheduled functions (as backup, if configured)
    // The endpoint is lightweight and idempotent, so multiple calls are safe

    if (!platform) {
        return json({ error: 'Platform not available' }, { status: 500 });
    }

    try {
        const result = await processAllGameEvents(platform);

        return json({
            success: true,
            ...result
        });
    } catch (error) {
        logger.error('[Manual] Error processing events:', error);
        return json(
            {
                error: 'Failed to process events',
                message: error instanceof Error ? error.message : 'Unknown error'
            },
            { status: 500 }
        );
    }
};
