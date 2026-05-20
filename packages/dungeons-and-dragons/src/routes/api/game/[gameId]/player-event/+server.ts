import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, VersionConflictError } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { bumpLastUpdateAt } from '$lib/game/gameVersion';
import { releaseSlotPresence, touchSlotConnection } from '$lib/game/player/slotClaims';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const body = (await request.json()) as {
            playerId?: string;
            type?: string;
            event?: string;
        };
        const eventType = body.type ?? body.event;
        if (eventType !== 'disconnect' && eventType !== 'presence') return json({ ok: true });

        const storage = GameStorage.create(platform!);
        const game = await storage.getGame(params.gameId);
        if (!game) return json({ ok: true });
        if (game.status !== 'ACTIVE' && game.status !== 'PAUSED') return json({ ok: true });

        const slot = parseInt(body.playerId ?? '', 10);
        if (Number.isNaN(slot)) return json({ ok: true });

        const player = game.players[slot];
        if (!player?.name.trim()) return json({ ok: true });

        if (eventType === 'presence') {
            touchSlotConnection(game, slot);
            const expected = bumpLastUpdateAt(game);
            try {
                await storage.saveGame(game, expected);
            } catch (error) {
                if (error instanceof VersionConflictError) {
                    return json({ ok: true });
                }
                throw error;
            }
            return json({ ok: true });
        }

        releaseSlotPresence(game, slot);
        game.activity = [...(game.activity ?? []), { at: Date.now(), message: `${player.name} disconnected` }];
        const expected = bumpLastUpdateAt(game);
        try {
            await storage.saveGame(game, expected);
        } catch (error) {
            if (error instanceof VersionConflictError) {
                const fresh = await storage.getGame(params.gameId);
                if (!fresh) return json({ ok: true });
                releaseSlotPresence(fresh, slot);
                fresh.activity = [
                    ...(fresh.activity ?? []),
                    { at: Date.now(), message: `${player.name} disconnected` }
                ];
                await storage.saveGame(fresh, bumpLastUpdateAt(fresh));
                await WebSocketNotifications.gameUpdate(fresh);
                return json({ ok: true });
            }
            throw error;
        }
        await WebSocketNotifications.gameUpdate(game);

        return json({ ok: true });
    } catch (error) {
        return handleApiError(error, 'player event');
    }
};
