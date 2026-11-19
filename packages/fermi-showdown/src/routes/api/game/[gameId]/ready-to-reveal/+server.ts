import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { redactGameForApi } from '#lib/game/redact.js';
import { acknowledgeReadyToReveal } from '#lib/game/phases.js';
import type { GameRecord } from '#lib/game/types.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { mutateGameRecordWithRetry } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerSlotIndex?: number };

        const slot = body.playerSlotIndex;
        if (typeof slot !== 'number' || slot < 0) {
            return json({ error: 'Invalid playerSlotIndex' }, { status: 400 });
        }

        const storage = GameStorage.create(requirePlatform(platform));
        const outcome = await mutateGameRecordWithRetry<GameRecord>({
            storage,
            gameId: gameId!,
            apply: (game, now) => {
                if (game.status !== 'ACTIVE') {
                    return { ok: false, status: 400, error: 'Game is not active' };
                }

                const ok = acknowledgeReadyToReveal(game, slot, now);
                if (!ok) {
                    if (game.fermi.phase !== 'DISCUSSION') {
                        return {
                            ok: false,
                            status: 400,
                            error: 'Ready to reveal can only be acknowledged during discussion'
                        };
                    }
                    return { ok: false, status: 400, error: 'Invalid player slot' };
                }
                return { ok: true };
            }
        });

        if (outcome.kind === 'error') {
            return json(
                {
                    error: outcome.error,
                    expectedLastUpdateAt: outcome.expectedLastUpdateAt,
                    actualLastUpdateAt: outcome.actualLastUpdateAt
                },
                { status: outcome.status }
            );
        }
        if (outcome.kind === 'rejected') {
            return json({ error: outcome.reason }, { status: 400 });
        }

        await WebSocketNotifications.gameUpdate(outcome.game);
        return json({ success: true, game: redactGameForApi(outcome.game, slot) });
    } catch (error) {
        return handleApiError(error, 'ready to reveal');
    }
};
