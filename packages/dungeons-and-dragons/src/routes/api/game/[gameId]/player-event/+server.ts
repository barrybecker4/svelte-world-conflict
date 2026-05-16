import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const body = (await request.json()) as { playerId?: string; event?: string };
        if (body.event !== 'disconnect') return json({ ok: true });

        const storage = GameStorage.create(platform!);
        const game = await storage.getGame(params.gameId);
        if (!game || game.status !== 'ACTIVE') return json({ ok: true });

        const slot = parseInt(body.playerId ?? '', 10);
        const player = game.players[slot];
        if (player) {
            game.activity = [...(game.activity ?? []), { at: Date.now(), message: `${player.name} disconnected` }];
            await storage.saveGame(game, game.lastUpdateAt);
            await WebSocketNotifications.gameUpdate(game);
        }

        return json({ ok: true });
    } catch (error) {
        return handleApiError(error, 'player event');
    }
};
