import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { requirePlatform } from 'multiplayer-framework/server';
import { mutationGuess } from '$lib/server/mutations';
import { redactGameForSlot } from '$lib/game/redact';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import type { ColorIndex } from '$lib/game/types';
import { GameStatsService } from '$lib/server/storage/GameStatsService';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const gameId = params.gameId;
        if (!gameId) return json({ error: 'Missing gameId' }, { status: 400 });
        const body = (await request.json()) as {
            playerSlotIndex?: number;
            pegs?: ColorIndex[];
        };
        const slot = body.playerSlotIndex;
        if (typeof slot !== 'number') {
            return json({ error: 'playerSlotIndex required' }, { status: 400 });
        }
        if (!Array.isArray(body.pegs)) {
            return json({ error: 'pegs required' }, { status: 400 });
        }

        const plat = requirePlatform(platform);
        const storage = GameStorage.create(plat);
        let game = await storage.loadGame(gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });

        const prevStatus = game.status;
        game = mutationGuess(game, slot, body.pegs, Date.now());
        await storage.saveGame(game);
        if (prevStatus !== 'COMPLETED' && game.status === 'COMPLETED') {
            await GameStatsService.create(plat).recordGameCompleted();
        }
        await WebSocketNotifications.gameUpdate(game);

        return json({ success: true, game: redactGameForSlot(game, slot) });
    } catch (error) {
        return handleApiError(error, 'submitting guess', 400);
    }
};
