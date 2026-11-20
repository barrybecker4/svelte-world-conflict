import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { releaseNamedSeat } from '#lib/waitingRoom/pendingView.js';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const gameId = params.gameId;
        if (!gameId) return json({ error: 'Missing gameId' }, { status: 400 });
        const body = (await request.json()) as { slotIndex?: number };
        if (typeof body.slotIndex !== 'number') {
            return json({ error: 'Slot index required' }, { status: 400 });
        }

        const plat = requirePlatform(platform);
        const storage = GameStorage.create(plat);
        const game = await storage.loadGame(gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });

        const next = releaseNamedSeat(game, body.slotIndex, Date.now());
        if (!next) return json({ error: 'Failed to leave game' }, { status: 400 });

        await storage.saveGame(next, game.lastUpdateAt);
        await WebSocketNotifications.notifyLobbyRosterChange(next, false);
        return json({ success: true });
    } catch (error) {
        return handleApiError(error, 'leaving game');
    }
};
