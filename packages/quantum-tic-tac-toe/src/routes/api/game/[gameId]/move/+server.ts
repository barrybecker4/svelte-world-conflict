import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { applySpookyMoveMutation } from '#lib/server/moveMutation.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { mutateGameRecordWithRetry } from 'multiplayer-framework/shared';
import type { GameRecord } from '#lib/game/types.js';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { a?: number; b?: number; playerSlotIndex?: number };
        const playerSlotIndex = body.playerSlotIndex ?? 0;
        const a = body.a;
        const b = body.b;

        if (typeof a !== 'number' || typeof b !== 'number' || a < 0 || a > 8 || b < 0 || b > 8) {
            return json({ error: 'Invalid cells; need a and b in 0-8' }, { status: 400 });
        }

        const storage = GameStorage.create(requirePlatform(platform));
        const outcome = await mutateGameRecordWithRetry<GameRecord>({
            storage,
            gameId: gameId!,
            apply: (game, now) => applySpookyMoveMutation(game, a, b, playerSlotIndex, now)
        });

        if (outcome.kind === 'error') {
            return json({ error: outcome.error }, { status: outcome.status });
        }
        if (outcome.kind === 'rejected') {
            return json({ error: outcome.reason }, { status: 400 });
        }

        await WebSocketNotifications.gameUpdate(outcome.game);

        return json({
            success: true,
            gameState: outcome.game.quantumState,
            status: outcome.game.status
        });
    } catch (error) {
        return handleApiError(error, 'spooky move', {
            platform: requirePlatform(platform),
            gameId: params.gameId
        });
    }
};
