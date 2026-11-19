import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { redactGameForSlot } from '#lib/game/redact.js';
import { mutationTick } from '#lib/server/mutations.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';

export const GET: RequestHandler = async ({ params, url, platform }) => {
    try {
        const gameId = params.gameId;
        if (!gameId) return json({ error: 'Missing gameId' }, { status: 400 });
        const forSlotRaw = url.searchParams.get('slot');
        const forSlot =
            forSlotRaw === null || forSlotRaw === '' ? null : Number.parseInt(forSlotRaw, 10);

        const plat = requirePlatform(platform);
        const storage = GameStorage.create(plat);
        let game = await storage.loadGame(gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });

        const prevUpdate = game.lastUpdateAt;
        const prevStatus = game.status;
        game = mutationTick(game, Date.now());
        if (game.lastUpdateAt !== prevUpdate || game.status !== prevStatus) {
            await storage.saveGame(game);
            try {
                await WebSocketNotifications.gameUpdate(game);
            } catch {
                /* ignore */
            }
        }

        const slot = Number.isFinite(forSlot as number) ? (forSlot as number) : null;
        return json(redactGameForSlot(game, slot));
    } catch (error) {
        return handleApiError(error, 'loading game');
    }
};
