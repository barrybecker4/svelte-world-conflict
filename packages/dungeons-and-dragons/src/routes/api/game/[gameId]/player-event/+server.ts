import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { releaseSlotSession } from '$lib/game/slotClaims';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const body = (await request.json()) as {
            playerId?: string;
            type?: string;
            event?: string;
        };
        const eventType = body.type ?? body.event;
        if (eventType !== 'disconnect') return json({ ok: true });

        const storage = GameStorage.create(platform!);
        const game = await storage.getGame(params.gameId);
        if (!game) return json({ ok: true });
        if (game.status !== 'ACTIVE' && game.status !== 'PAUSED') return json({ ok: true });

        const slot = parseInt(body.playerId ?? '', 10);
        if (Number.isNaN(slot)) return json({ ok: true });

        const player = game.players[slot];
        if (!player?.name.trim()) return json({ ok: true });

        releaseSlotSession(game, slot);
        game.activity = [...(game.activity ?? []), { at: Date.now(), message: `${player.name} disconnected` }];
        game.lastUpdateAt = Date.now();
        await storage.saveGame(game, game.lastUpdateAt);
        await WebSocketNotifications.gameUpdate(game);

        return json({ ok: true });
    } catch (error) {
        return handleApiError(error, 'player event');
    }
};
