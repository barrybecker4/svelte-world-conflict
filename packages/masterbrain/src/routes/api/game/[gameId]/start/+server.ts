import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { requirePlatform } from 'multiplayer-framework/server';
import { activateGameFromLobby, canHostStart } from '$lib/game/startFromLobby';
import { redactGameForSlot } from '$lib/game/redact';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const gameId = params.gameId;
        if (!gameId) return json({ error: 'Missing gameId' }, { status: 400 });
        const body = (await request.json()) as { playerSlotIndex?: number };
        const slot = body.playerSlotIndex;
        if (typeof slot !== 'number') {
            return json({ error: 'playerSlotIndex required' }, { status: 400 });
        }

        const plat = requirePlatform(platform);
        const storage = GameStorage.create(plat);
        const game = await storage.loadGame(gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });
        if (game.hostSlotIndex !== slot) {
            return json({ error: 'Only the host can start' }, { status: 403 });
        }
        if (!canHostStart(game)) {
            return json({ error: 'All seats must be filled' }, { status: 400 });
        }

        activateGameFromLobby(game, Date.now());
        await storage.saveGame(game);
        await WebSocketNotifications.gameStarted(game);
        await WebSocketNotifications.gameUpdate(game);

        return json({ success: true, game: redactGameForSlot(game, slot) });
    } catch (error) {
        return handleApiError(error, 'starting game');
    }
};
