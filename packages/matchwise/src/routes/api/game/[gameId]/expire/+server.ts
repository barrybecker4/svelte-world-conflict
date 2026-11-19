import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { redactGameForApi } from '#lib/game/redact.js';
import { expireTimedGameIfNeeded } from '#lib/game/logic.js';
import type { GameRecord } from '#lib/game/types.js';
import { parseExpireBody } from '#lib/server/requestBodies.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { mutateGameRecordWithRetry } from 'multiplayer-framework/shared';

type ExpireData = { completed: boolean; alreadyCompleted: boolean };

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const parsed = parseExpireBody(await request.json());
        if (!parsed.ok) {
            return json({ error: parsed.error }, { status: parsed.status });
        }
        const { playerSlotIndex: slot } = parsed.value;

        const plat = requirePlatform(platform);
        const storage = GameStorage.create(plat);

        const outcome = await mutateGameRecordWithRetry<GameRecord, ExpireData>({
            storage,
            gameId: gameId!,
            apply: game => {
                const player = game.players.find(p => p.slotIndex === slot);
                if (!player?.name) {
                    return { ok: false, status: 403, error: 'Invalid player slot' };
                }

                if (game.status === 'COMPLETED') {
                    return { ok: true, data: { completed: false, alreadyCompleted: true } };
                }

                if (game.status !== 'ACTIVE') {
                    return { ok: false, status: 400, error: 'Game is not active' };
                }

                if (game.matchwise.endsAt == null) {
                    return { ok: false, status: 400, error: 'Game is not timed' };
                }

                const completed = expireTimedGameIfNeeded(game, Date.now());
                if (!completed) {
                    return { ok: false, status: 400, error: 'Time has not expired yet' };
                }

                game.lastUpdateAt = Date.now();
                return { ok: true, data: { completed: true, alreadyCompleted: false } };
            }
        });

        if (outcome.kind === 'error') {
            return json({ error: outcome.error }, { status: outcome.status });
        }
        if (outcome.kind === 'rejected') {
            return json({ error: outcome.reason }, { status: 400 });
        }

        if (outcome.data.completed) {
            await WebSocketNotifications.gameUpdate(outcome.game);
            await GameStatsService.create(plat).recordGameCompleted(outcome.game);
            await WebSocketNotifications.lobbyGameRemoved(gameId!);
        }

        return json({
            ok: true,
            completed: outcome.data.completed || outcome.data.alreadyCompleted,
            game: redactGameForApi(outcome.game, slot)
        });
    } catch (error) {
        return handleApiError(error, 'expiring timed game');
    }
};
