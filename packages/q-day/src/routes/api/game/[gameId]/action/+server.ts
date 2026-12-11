import type { RequestHandler } from './$types';
import type { CoopAction } from '#lib/core/coop/types.js';
import { applyCoopAction } from '#lib/game/logic.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { jsonMutationResult, portsFromPlatform, runGameMutation } from '#lib/server/runGameMutation.js';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const body = (await request.json()) as {
            action?: CoopAction;
            seatIndex?: number;
        };
        if (!body.action) {
            return jsonMutationResult({ ok: false, error: 'action required', status: 400 });
        }
        const seatIndex = body.seatIndex ?? 0;
        let action: CoopAction = body.action;
        if (
            action.type === 'markReady' ||
            action.type === 'unmarkReady' ||
            action.type === 'chooseScheme' ||
            action.type === 'migrate' ||
            action.type === 'research' ||
            action.type === 'claimWallet' ||
            action.type === 'unclaimWallet' ||
            action.type === 'relayBoost' ||
            action.type === 'shieldWallet' ||
            action.type === 'ping'
        ) {
            action = { ...action, seatIndex };
        }

        const result = await runGameMutation({
            ports: portsFromPlatform(requirePlatform(platform)),
            gameId: params.gameId,
            viewerSlot: seatIndex,
            mutate: game => {
                if (game.status !== 'ACTIVE') {
                    return { error: 'Game not active', status: 400 };
                }
                let qDayState = applyCoopAction(game.qDayState, action);
                if (action.type === 'markReady') {
                    const humans = qDayState.seats.filter(seat => !seat.isAI);
                    const humansReady = humans.length === 0 || humans.every(seat => seat.ready);
                    if (humansReady) {
                        qDayState = applyCoopAction(qDayState, { type: 'runAiTurn' });
                        qDayState = applyCoopAction(qDayState, { type: 'advanceEpoch' });
                    }
                }
                const status = qDayState.phase === 'won' || qDayState.phase === 'lost' ? 'COMPLETED' : game.status;
                return { ...game, status, qDayState };
            }
        });
        return jsonMutationResult(result);
    } catch (error) {
        return handleApiError(error, 'applying action');
    }
};
