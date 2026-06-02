import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { verifyServiceAuth } from '$lib/server/auth/serviceAuth';

/** Session worker pulls authoritative game snapshots when local KV / notify are out of sync. */
export const GET: RequestHandler = async ({ params, request, platform }) => {
    if (!verifyServiceAuth(request, platform?.env)) {
        return json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!platform?.env?.DND_KV) {
        return json({ error: 'Storage not configured' }, { status: 503 });
    }
    const game = await GameStorage.create(platform).getGame(params.gameId);
    if (!game) return json({ error: 'Game not found' }, { status: 404 });
    return json({ gameRecord: game });
};
