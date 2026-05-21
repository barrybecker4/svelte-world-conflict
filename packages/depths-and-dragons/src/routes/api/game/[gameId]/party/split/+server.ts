import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications, wsNotifyEnv } from '$lib/server/WebSocketNotifier';
import { applyPartySplit } from '$lib/server/partyActions';
import { PartyLayoutError } from '$lib/game/party/partyLayout';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const body = (await request.json()) as { playerSlot?: number; takeSlots?: number[] };
        const playerSlot = body.playerSlot;
        const takeSlots = body.takeSlots;
        if (playerSlot == null || !Array.isArray(takeSlots)) {
            return json({ error: 'playerSlot and takeSlots required' }, { status: 400 });
        }

        const storage = GameStorage.create(platform!);
        const game = await storage.getGame(params.gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });
        if (game.status !== 'ACTIVE') return json({ error: 'Game is not active' }, { status: 400 });

        const systemMsg = applyPartySplit(game, playerSlot, takeSlots);
        game.lastUpdateAt = Date.now();
        await storage.saveGame(game);
        await WebSocketNotifications.gameUpdate(game, wsNotifyEnv(platform));

        return json({ game, systemMessage: systemMsg });
    } catch (error) {
        if (error instanceof PartyLayoutError) {
            return json({ error: error.message }, { status: 400 });
        }
        return handleApiError(error, 'splitting party');
    }
};
