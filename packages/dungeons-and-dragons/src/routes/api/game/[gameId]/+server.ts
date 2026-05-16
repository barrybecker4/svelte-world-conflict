import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';

export const GET: RequestHandler = async ({ params, platform }) => {
    try {
        const storage = GameStorage.create(platform!);
        const game = await storage.getGame(params.gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });
        return json(
            { game },
            { headers: { 'Cache-Control': 'no-store' } }
        );
    } catch (error) {
        return handleApiError(error, 'loading game');
    }
};
