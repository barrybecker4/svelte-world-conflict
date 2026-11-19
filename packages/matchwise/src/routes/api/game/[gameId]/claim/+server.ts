import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { redactGameForApi } from '#lib/game/redact.js';
import { claimMatch, expireTimedGameIfNeeded, type ClaimResult } from '#lib/game/logic.js';
import type { GameRecord } from '#lib/game/types.js';
import { parseClaimBody } from '#lib/server/requestBodies.js';
import { requirePlatform, recordPlatformPlayForUsers } from 'multiplayer-framework/server';
import { mutateGameRecordWithRetry } from 'multiplayer-framework/shared';

type ClaimData = { result: ClaimResult; completed: boolean };

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const parsed = parseClaimBody(await request.json());
        if (!parsed.ok) {
            return json({ error: parsed.error }, { status: parsed.status });
        }
        const { playerSlotIndex: slot, cardIds } = parsed.value;

        const plat = requirePlatform(platform);
        const storage = GameStorage.create(plat);

        const outcome = await mutateGameRecordWithRetry<GameRecord, ClaimData>({
            storage,
            gameId: gameId!,
            apply: game => {
                const player = game.players.find(p => p.slotIndex === slot);
                if (!player?.name) {
                    return { ok: false, status: 403, error: 'Invalid player slot' };
                }

                if (game.status === 'COMPLETED') {
                    return {
                        ok: true,
                        data: {
                            result: { ok: false, pointsDelta: 0, reason: 'Game is not active' },
                            completed: false
                        }
                    };
                }

                if (game.status !== 'ACTIVE') {
                    return { ok: false, status: 400, error: 'Game is not active' };
                }

                const now = Date.now();
                if (expireTimedGameIfNeeded(game, now)) {
                    game.lastUpdateAt = now;
                    return {
                        ok: true,
                        data: {
                            result: { ok: false, pointsDelta: 0, reason: 'Time is up' },
                            completed: true
                        }
                    };
                }

                const result = claimMatch(game, slot, cardIds, now);
                const completed = game.matchwise.winnerSlots != null;
                game.lastUpdateAt = now;
                return { ok: true, data: { result, completed } };
            }
        });

        if (outcome.kind === 'error') {
            return json({ error: outcome.error }, { status: outcome.status });
        }
        if (outcome.kind === 'rejected') {
            return json({ error: outcome.reason }, { status: 400 });
        }

        const { result, completed } = outcome.data;
        await WebSocketNotifications.gameUpdate(outcome.game);
        if (completed) {
            await GameStatsService.create(plat).recordGameCompleted(outcome.game);
            void recordPlatformPlayForUsers(
                plat.env?.AUTH_KV,
                outcome.game.players.filter(p => !p.isAI).map(p => p.userId),
                'matchwise',
                'completed'
            );
            await WebSocketNotifications.lobbyGameRemoved(gameId!);
        }

        return json({
            ok: result.ok,
            reason: result.reason,
            pointsDelta: result.pointsDelta,
            game: redactGameForApi(outcome.game, slot)
        });
    } catch (error) {
        return handleApiError(error, 'claiming match');
    }
};
