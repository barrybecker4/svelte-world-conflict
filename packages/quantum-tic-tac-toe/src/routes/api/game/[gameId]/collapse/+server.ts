import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { applyCollapseMutation } from '#lib/server/collapseMutation.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { mutateGameRecordWithRetry } from 'multiplayer-framework/shared';
import type { GameRecord } from '#lib/game/types.js';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { optionIndex?: number; playerSlotIndex?: number };
        const playerSlotIndex = body.playerSlotIndex ?? 0;
        const optionIndex = body.optionIndex;

        if (optionIndex !== 0 && optionIndex !== 1) {
            return json({ error: 'optionIndex must be 0 or 1' }, { status: 400 });
        }

        const storage = GameStorage.create(requirePlatform(platform));
        const outcome = await mutateGameRecordWithRetry<GameRecord>({
            storage,
            gameId: gameId!,
            apply: (game, now) =>
                applyCollapseMutation(game, optionIndex as 0 | 1, playerSlotIndex, now)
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
        return handleApiError(error, 'collapse choice', {
            platform: requirePlatform(platform),
            gameId: params.gameId
        });
    }
};
