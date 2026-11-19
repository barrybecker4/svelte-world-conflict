import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { mutationTick } from '#lib/server/mutations.js';
import { redactGameForSlot } from '#lib/game/redact.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const gameId = params.gameId;
        if (!gameId) return json({ error: 'Missing gameId' }, { status: 400 });
        const body = (await request.json().catch(() => ({}))) as { playerSlotIndex?: number };
        const slot = typeof body.playerSlotIndex === 'number' ? body.playerSlotIndex : null;

        const plat = requirePlatform(platform);
        const storage = GameStorage.create(plat);
        let game = await storage.loadGame(gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });

        const prevUpdate = game.lastUpdateAt;
        const prevStatus = game.status;
        game = mutationTick(game, Date.now());
        if (game.lastUpdateAt !== prevUpdate || game.status !== prevStatus) {
            await storage.saveGame(game);
            if (prevStatus !== 'COMPLETED' && game.status === 'COMPLETED') {
                await GameStatsService.create(plat).recordGameCompleted();
            }
            await WebSocketNotifications.gameUpdate(game);
        }

        return json({ success: true, game: redactGameForSlot(game, slot) });
    } catch (error) {
        return handleApiError(error, 'tick');
    }
};
