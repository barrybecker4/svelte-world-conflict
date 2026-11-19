import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { jsonFromMutateOutcome, playOutcomeToApply } from '#lib/server/mutateHttp.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { applyExchange, applyTurnTimeoutPass } from '#lib/game/play/apply.js';
import { coerceSlotIndex } from '#lib/game/play/slot.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { mutateGameRecordWithRetry } from 'multiplayer-framework/shared';
import type { GameRecord } from '#lib/game/types.js';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const gameId = params.gameId!;
        const body = (await request.json()) as { playerSlotIndex?: number; tileIds?: string[] };
        const slot = coerceSlotIndex(body.playerSlotIndex);
        if (slot == null || !Array.isArray(body.tileIds)) {
            return json({ error: 'playerSlotIndex and tileIds required' }, { status: 400 });
        }

        const storage = GameStorage.create(requirePlatform(platform));
        const outcome = await mutateGameRecordWithRetry<GameRecord>({
            storage,
            gameId,
            prepare: (game, now) => {
                applyTurnTimeoutPass(game, now);
            },
            apply: (game, now) => playOutcomeToApply(applyExchange(game, slot, body.tileIds!, now))
        });
        return jsonFromMutateOutcome(outcome, { slot, gameId });
    } catch (error) {
        return handleApiError(error, 'exchanging tiles');
    }
};
