import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { connectPlayerSlot, pruneStaleConnections, validateSlotClaim } from '$lib/game/player/slotClaims';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const body = (await request.json()) as { slotIndex?: number; claimId?: string };
        const slotIndex = body.slotIndex;
        const claimId = (body.claimId ?? '').trim();
        if (slotIndex == null || Number.isNaN(slotIndex) || !claimId) {
            return json({ error: 'slotIndex and claimId are required' }, { status: 400 });
        }

        const storage = GameStorage.create(platform!);
        const game = await storage.getGame(params.gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });
        if (game.status !== 'ACTIVE' && game.status !== 'PAUSED') {
            return json({ error: 'Game is not in progress' }, { status: 400 });
        }

        pruneStaleConnections(game);
        const validationError = validateSlotClaim(game, slotIndex, claimId);
        if (validationError) return json({ error: validationError }, { status: 409 });

        connectPlayerSlot(game, slotIndex, claimId);
        game.lastUpdateAt = Date.now();
        await storage.saveGame(game, game.lastUpdateAt);
        await WebSocketNotifications.gameUpdate(game);

        return json({ game, playerSlotIndex: slotIndex, claimId });
    } catch (error) {
        return handleApiError(error, 'claiming player slot');
    }
};
