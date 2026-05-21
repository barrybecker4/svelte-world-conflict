import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications, wsNotifyEnv } from '$lib/server/WebSocketNotifier';
import { bumpLastUpdateAt } from '$lib/game/gameVersion';

export const POST: RequestHandler = async ({ params, platform }) => {
    try {
        const storage = GameStorage.create(platform!);
        const game = await storage.getGame(params.gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });
        if (game.status !== 'ACTIVE') return json({ error: 'Game not active' }, { status: 400 });

        game.status = 'PAUSED';
        await storage.saveGame(game, bumpLastUpdateAt(game));
        await WebSocketNotifications.gameUpdate(game, wsNotifyEnv(platform));

        return json({ game, message: 'Game paused' });
    } catch (error) {
        return handleApiError(error, 'pausing game');
    }
};
