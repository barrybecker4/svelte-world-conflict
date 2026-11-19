import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { handleApiError, requirePlatform } from '#lib/server/api-utils.js';
import { verifyServiceAuth } from '#lib/server/auth/serviceAuth.js';

/** Session worker pulls authoritative game snapshots when local KV / notify are out of sync. */
export const GET: RequestHandler = async ({ params, request, platform }) => {
    try {
        if (!verifyServiceAuth(request, platform?.env)) {
            return json({ error: 'Unauthorized' }, { status: 401 });
        }
        const validPlatform = requirePlatform(platform);
        if (!validPlatform.env?.DND_KV) {
            return json({ error: 'Storage not configured' }, { status: 503 });
        }
        const game = await GameStorage.create(validPlatform).getGame(params.gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });
        return json({ gameRecord: game });
    } catch (error) {
        return handleApiError(error, 'loading internal game');
    }
};
