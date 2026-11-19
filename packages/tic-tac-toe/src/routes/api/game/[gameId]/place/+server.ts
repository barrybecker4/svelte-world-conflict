import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { applyPlaceMutation } from '#lib/server/placeMutation.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { mutateGameRecordWithRetry } from 'multiplayer-framework/shared';
import type { GameRecord } from '#lib/game/types.js';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { cell: number; playerSlotIndex?: number };
        const cell = body.cell;
        const playerSlotIndex = body.playerSlotIndex ?? 0;

        if (typeof cell !== 'number' || cell < 0 || cell > 8) {
            return json({ error: 'Invalid cell; must be 0-8' }, { status: 400 });
        }

        const storage = GameStorage.create(requirePlatform(platform));
        const outcome = await mutateGameRecordWithRetry<GameRecord>({
            storage,
            gameId: gameId!,
            apply: (game, now) => applyPlaceMutation(game, cell, playerSlotIndex, now)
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
            gameState: outcome.game.tttState,
            status: outcome.game.status
        });
    } catch (error) {
        return handleApiError(error, 'placing move');
    }
};
