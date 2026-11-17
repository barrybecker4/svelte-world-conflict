import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { requirePlatform } from 'multiplayer-framework/server';
import { mutationScore } from '$lib/server/mutations';
import { redactGameForSlot } from '$lib/game/redact';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { GameStatsService } from '$lib/server/storage/GameStatsService';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const gameId = params.gameId;
        if (!gameId) return json({ error: 'Missing gameId' }, { status: 400 });
        const body = (await request.json()) as {
            playerSlotIndex?: number;
            guesserSlot?: number;
        };
        const slot = body.playerSlotIndex;
        const guesserSlot = body.guesserSlot;
        if (typeof slot !== 'number' || typeof guesserSlot !== 'number') {
            return json({ error: 'playerSlotIndex and guesserSlot required' }, { status: 400 });
        }

        const plat = requirePlatform(platform);
        const storage = GameStorage.create(plat);
        let game = await storage.loadGame(gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });
        if (slot !== game.masterSlotIndex) {
            return json({ error: 'Only the Master can score' }, { status: 403 });
        }

        const prevStatus = game.status;
        game = mutationScore(game, guesserSlot, Date.now());
        await storage.saveGame(game);
        if (prevStatus !== 'COMPLETED' && game.status === 'COMPLETED') {
            await GameStatsService.create(plat).recordGameCompleted();
        }
        await WebSocketNotifications.gameUpdate(game);

        return json({ success: true, game: redactGameForSlot(game, slot) });
    } catch (error) {
        return handleApiError(error, 'scoring guess', 400);
    }
};
