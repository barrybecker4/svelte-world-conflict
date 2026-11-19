import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { verifyServiceAuth } from '#lib/server/auth/serviceAuth.js';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ request, url, platform }) => {
    if (!platform) {
        return json({ error: 'Platform not available' }, { status: 503 });
    }
    if (!verifyServiceAuth(request, platform.env)) {
        return json({ error: 'Unauthorized' }, { status: 401 });
    }

    const dryRun = url.searchParams.get('dryRun') === 'true';

    try {
        logger.info(`[admin/cleanup] starting dryRun=${dryRun}`);
        const storage = GameStorage.create(platform);
        const result = await storage.pruneExpiredGames({ dryRun });
        return json({ success: true, dryRun, ...result });
    } catch (error) {
        logger.error('[admin/cleanup] failed:', error);
        return json({ error: 'Cleanup failed' }, { status: 500 });
    }
};
