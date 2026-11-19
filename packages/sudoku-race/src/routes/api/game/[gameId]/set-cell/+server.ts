import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { redactGameForApi } from '#lib/game/wire/redact.js';
import { applySetCell } from '#lib/game/play/setCell.js';
import type { GameRecord } from '#lib/game/types.js';
import { requirePlatform, recordPlatformPlayForUsers } from 'multiplayer-framework/server';
import { mutateGameRecordWithRetry } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as {
            playerSlotIndex?: number;
            row?: number;
            col?: number;
            value?: number;
        };

        const slot = body.playerSlotIndex;
        const row = body.row;
        const col = body.col;
        const value = body.value;

        if (
            typeof slot !== 'number' ||
            typeof row !== 'number' ||
            typeof col !== 'number' ||
            typeof value !== 'number'
        ) {
            return json({ error: 'playerSlotIndex, row, col, and value are required' }, { status: 400 });
        }

        const plat = requirePlatform(platform);
        const storage = GameStorage.create(plat);

        const outcome = await mutateGameRecordWithRetry<
            GameRecord,
            { gameEnded: boolean; mistake: boolean; eliminated: boolean }
        >({
            storage,
            gameId: gameId!,
            apply: (game, now) => {
                const player = game.players.find(p => p.slotIndex === slot);
                if (!player?.name.trim()) {
                    return { ok: false, status: 403, error: 'Invalid player slot' };
                }

                const result = applySetCell(game, slot, row, col, value, now);
                if (!result.ok) {
                    return { ok: false, reason: result.reason ?? 'Invalid move' };
                }
                return {
                    ok: true,
                    data: {
                        gameEnded: result.gameEnded ?? false,
                        mistake: result.mistake ?? false,
                        eliminated: result.eliminated ?? false
                    }
                };
            }
        });

        if (outcome.kind === 'error') {
            return json({ error: outcome.error }, { status: outcome.status });
        }
        if (outcome.kind === 'rejected') {
            return json(
                { ok: false, reason: outcome.reason, error: outcome.reason },
                { status: 400 }
            );
        }

        if (outcome.data.gameEnded) {
            await GameStatsService.create(plat).recordGameCompleted(outcome.game);
            void recordPlatformPlayForUsers(
                plat.env?.AUTH_KV,
                outcome.game.players.filter(p => !p.isAI).map(p => p.userId),
                'sudoku-race',
                'completed'
            );
        }

        await WebSocketNotifications.gameUpdate(outcome.game);

        return json({
            ok: true,
            gameEnded: outcome.data.gameEnded,
            mistake: outcome.data.mistake,
            eliminated: outcome.data.eliminated,
            game: redactGameForApi(outcome.game, slot)
        });
    } catch (error) {
        return handleApiError(error, 'setting cell');
    }
};
