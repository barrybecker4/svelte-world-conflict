import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';

export const POST: RequestHandler = async ({ params, platform }) => {
    try {
        const storage = GameStorage.create(platform!);
        const game = await storage.getGame(params.gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });
        if (game.status !== 'ACTIVE') return json({ error: 'Game not active' }, { status: 400 });

        game.status = 'PAUSED';
        game.lastUpdateAt = Date.now();
        await storage.saveGame(game, game.lastUpdateAt);

        return json({ game, message: 'Game paused' });
    } catch (error) {
        return handleApiError(error, 'pausing game');
    }
};
