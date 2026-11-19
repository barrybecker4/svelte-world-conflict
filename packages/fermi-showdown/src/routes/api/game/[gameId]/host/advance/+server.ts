import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { forceHostPhaseSkip } from '#lib/game/phases.js';
import type { GameRecord } from '#lib/game/types.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { mutateGameRecordWithRetry } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerSlotIndex?: number };
        const slot = body.playerSlotIndex;

        const storage = GameStorage.create(requirePlatform(platform));
        const outcome = await mutateGameRecordWithRetry<GameRecord>({
            storage,
            gameId: gameId!,
            apply: (game, now) => {
                if (typeof slot !== 'number' || slot !== game.hostSlotIndex) {
                    return { ok: false, status: 403, error: 'Only the host can advance the phase' };
                }
                if (game.status !== 'ACTIVE') {
                    return { ok: false, status: 400, error: 'Game is not active' };
                }
                forceHostPhaseSkip(game, now);
                return { ok: true };
            }
        });

        if (outcome.kind === 'error') {
            return json({ error: outcome.error }, { status: outcome.status });
        }
        if (outcome.kind === 'rejected') {
            return json({ error: outcome.reason }, { status: 400 });
        }

        await WebSocketNotifications.gameUpdate(outcome.game);
        return json({ success: true, game: outcome.game });
    } catch (error) {
        return handleApiError(error, 'host advance');
    }
};
