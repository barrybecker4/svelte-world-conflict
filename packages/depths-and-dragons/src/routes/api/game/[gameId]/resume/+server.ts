import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { bumpLastUpdateAt } from '$lib/game/gameVersion';

export const POST: RequestHandler = async ({ params, platform }) => {
    try {
        const storage = GameStorage.create(platform!);
        const game = await storage.getGame(params.gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });
        if (game.status !== 'PAUSED') return json({ error: 'Game is not paused' }, { status: 400 });

        game.status = 'ACTIVE';
        await storage.saveGame(game, bumpLastUpdateAt(game));
        await WebSocketNotifications.resumeSession(game.gameId);
        await WebSocketNotifications.gameUpdate(game);

        return json({ game });
    } catch (error) {
        return handleApiError(error, 'resuming game');
    }
};
