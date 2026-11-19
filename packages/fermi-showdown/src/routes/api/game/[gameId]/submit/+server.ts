import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { redactGameForApi } from '#lib/game/redact.js';
import { armAnsweringPhaseDeadline } from '#lib/game/phases.js';
import type { GameRecord } from '#lib/game/types.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { mutateGameRecordWithRetry } from 'multiplayer-framework/shared';

function validPositive(n: unknown): n is number {
    return typeof n === 'number' && Number.isFinite(n) && n > 0;
}

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as {
            playerSlotIndex?: number;
            guess?: number;
            low?: number;
            high?: number;
            reasoning?: string;
        };

        const slot = body.playerSlotIndex;
        if (typeof slot !== 'number' || slot < 0) {
            return json({ error: 'Invalid playerSlotIndex' }, { status: 400 });
        }

        if (!validPositive(body.guess) || !validPositive(body.low) || !validPositive(body.high)) {
            return json({ error: 'guess, low, and high must be finite numbers > 0' }, { status: 400 });
        }
        const { guess, low, high } = body;
        if (low > high) {
            return json({ error: 'low must be <= high' }, { status: 400 });
        }
        if (guess < low || guess > high) {
            return json({ error: 'guess must lie between low and high' }, { status: 400 });
        }

        const reasoning =
            typeof body.reasoning === 'string' ? body.reasoning.trim().slice(0, 2000) : undefined;

        const storage = GameStorage.create(requirePlatform(platform));
        const outcome = await mutateGameRecordWithRetry<GameRecord>({
            storage,
            gameId: gameId!,
            apply: (game, now) => {
                if (game.status !== 'ACTIVE') {
                    return { ok: false, status: 400, error: 'Game is not active' };
                }
                if (game.fermi.phase !== 'ANSWERING') {
                    return {
                        ok: false,
                        status: 400,
                        error: 'Submissions are only accepted during the answering phase'
                    };
                }

                const player = game.players.find(p => p.slotIndex === slot);
                if (!player?.name) {
                    return { ok: false, status: 400, error: 'Invalid player slot' };
                }

                game.fermi.submissions[String(slot)] = {
                    guess,
                    low,
                    high,
                    reasoning: reasoning || undefined,
                    submittedAt: now
                };
                armAnsweringPhaseDeadline(game, now);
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
        return handleApiError(error, 'submitting answer');
    }
};
