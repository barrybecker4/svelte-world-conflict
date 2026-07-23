import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, VersionConflictError } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { redactGameForApi } from '$lib/game/redact';
import { acknowledgeReadyToReveal } from '$lib/game/phases';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerSlotIndex?: number };

        const slot = body.playerSlotIndex;
        if (typeof slot !== 'number' || slot < 0) {
            return json({ error: 'Invalid playerSlotIndex' }, { status: 400 });
        }

        const storage = GameStorage.create(requirePlatform(platform));
        const game = await storage.loadGame(gameId!);
        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }
        if (game.status !== 'ACTIVE') {
            return json({ error: 'Game is not active' }, { status: 400 });
        }

        const now = Date.now();
        const ok = acknowledgeReadyToReveal(game, slot, now);
        if (!ok) {
            if (game.fermi.phase !== 'DISCUSSION') {
                return json({ error: 'Ready to reveal can only be acknowledged during discussion' }, { status: 400 });
            }
            return json({ error: 'Invalid player slot' }, { status: 400 });
        }

        const expected = game.lastUpdateAt;
        await storage.saveGame(game, expected);
        await WebSocketNotifications.gameUpdate(game);

        return json({ success: true, game: redactGameForApi(game, slot) });
    } catch (error) {
        if (error instanceof VersionConflictError) {
            return json(
                {
                    error: error.message,
                    expectedLastUpdateAt: error.expectedLastUpdateAt,
                    actualLastUpdateAt: error.actualLastUpdateAt
                },
                { status: 409 }
            );
        }
        return handleApiError(error, 'ready to reveal');
    }
};
