import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, VersionConflictError } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { forceHostPhaseSkip } from '$lib/game/phases';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerSlotIndex?: number };
        const slot = body.playerSlotIndex;

        const storage = GameStorage.create(requirePlatform(platform));
        const game = await storage.loadGame(gameId!);
        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }
        if (typeof slot !== 'number' || slot !== game.hostSlotIndex) {
            return json({ error: 'Only the host can advance the phase' }, { status: 403 });
        }
        if (game.status !== 'ACTIVE') {
            return json({ error: 'Game is not active' }, { status: 400 });
        }

        const now = Date.now();
        const expected = game.lastUpdateAt;
        forceHostPhaseSkip(game, now);
        await storage.saveGame(game, expected);
        await WebSocketNotifications.gameUpdate(game);

        return json({ success: true, game });
    } catch (error) {
        if (error instanceof VersionConflictError) {
            return json({ error: error.message }, { status: 409 });
        }
        return handleApiError(error, 'host advance');
    }
};
