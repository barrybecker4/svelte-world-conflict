/**
 * Manual event processing endpoint for local development

 * This endpoint allows manual triggering for local testing
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { processAllGameEvents } from '$lib/server/processing/processAllGameEvents';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ platform }) => {
    // Disable this endpoint in production - This prevents excessive Cloudflare usage
    const isDev = import.meta.env.DEV ?? false;
    if (!isDev) {
        logger.warn('[Admin] process-events endpoint called in production - returning 404');
        return json({ error: 'Not found' }, { status: 404 });
    }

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
        return json({
            error: 'Failed to process events',
            message: error instanceof Error ? error.message : 'Unknown error'
        }, { status: 500 });
    }
};
