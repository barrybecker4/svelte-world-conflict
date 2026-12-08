import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleApiError } from '#lib/server/api-utils.js';
import { requirePlatform } from 'multiplayer-framework/server';
import {
    activateGameFromLobby,
    canHostStart,
    canStartAnyway,
    fillEmptySeatsWithAi,
    hasOpenSeats
} from '#lib/game/startFromLobby.js';
import { jsonMutationResult, portsFromPlatform, runGameMutation } from '#lib/server/runGameMutation.js';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const gameId = params.gameId;
        if (!gameId) return json({ error: 'Missing gameId' }, { status: 400 });
        const body = (await request.json()) as { playerSlotIndex?: number; startAnyway?: boolean };
        const slot = body.playerSlotIndex;
        if (typeof slot !== 'number') {
            return json({ error: 'playerSlotIndex required' }, { status: 400 });
        }
        const startAnyway = body.startAnyway === true;

        const result = await runGameMutation({
            ports: portsFromPlatform(requirePlatform(platform)),
            gameId,
            viewerSlot: slot,
            notify: 'started+update',
            mutate: game => {
                if (game.status !== 'PENDING') {
                    return { error: 'Game is not pending', status: 400 };
                }
                if ((game.hostSlotIndex ?? 0) !== slot) {
                    return { error: 'Only the host can start', status: 403 };
                }
                if (hasOpenSeats(game)) {
                    if (!startAnyway || !canStartAnyway(game)) {
                        return {
                            error: 'Open seats remain; use startAnyway to fill with AI',
                            status: 400
                        };
                    }
                    fillEmptySeatsWithAi(game);
                } else if (!canHostStart(game)) {
                    return { error: 'All seats must be filled', status: 400 };
                }
                activateGameFromLobby(game, Date.now());
                return game;
            }
        });
        return jsonMutationResult(result);
    } catch (error) {
        return handleApiError(error, 'starting game');
    }
};
