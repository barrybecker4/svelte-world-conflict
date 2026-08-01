import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { redactGameForApi } from '$lib/game/redact';
import { isSeatedPlayer, markRematchArrival } from '$lib/game/rematch';
import type { GameRecord } from '$lib/game/types';
import { parseRematchBody } from '$lib/server/requestBodies';
import { requirePlatform } from 'multiplayer-framework/server';
import { mutateGameRecordWithRetry } from 'multiplayer-framework/shared';

type ArriveData = { started: boolean };

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const parsed = parseRematchBody(await request.json());
        if (!parsed.ok) {
            return json({ error: parsed.error }, { status: parsed.status });
        }
        const { playerSlotIndex: slot } = parsed.value;

        const plat = requirePlatform(platform);
        const storage = GameStorage.create(plat);

        const outcome = await mutateGameRecordWithRetry<GameRecord, ArriveData>({
            storage,
            gameId: gameId!,
            apply: game => {
                if (!isSeatedPlayer(game, slot)) {
                    return { ok: false, status: 403, error: 'Invalid player slot' };
                }

                if (game.status === 'ACTIVE' || game.status === 'COMPLETED') {
                    return { ok: true, data: { started: false } };
                }

                if (game.status !== 'PENDING') {
                    return { ok: false, status: 400, error: 'Game is not pending' };
                }

                const { started } = markRematchArrival(game, slot, Date.now());
                return { ok: true, data: { started } };
            }
        });

        if (outcome.kind === 'error') {
            return json({ error: outcome.error }, { status: outcome.status });
        }
        if (outcome.kind === 'rejected') {
            return json({ error: outcome.reason }, { status: 400 });
        }

        await WebSocketNotifications.notifyLobbyRosterChange(outcome.game, outcome.data.started);

        return json({
            started: outcome.data.started,
            game:
                outcome.game.status === 'ACTIVE'
                    ? redactGameForApi(outcome.game, slot)
                    : outcome.game
        });
    } catch (error) {
        return handleApiError(error, 'recording rematch arrival');
    }
};
