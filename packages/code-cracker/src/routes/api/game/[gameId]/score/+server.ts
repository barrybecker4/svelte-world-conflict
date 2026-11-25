import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleApiError } from '#lib/server/api-utils.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { mutationScore } from '#lib/server/mutations.js';
import {
    jsonMutationResult,
    portsFromPlatform,
    runGameMutation
} from '#lib/server/runGameMutation.js';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const gameId = params.gameId;
        if (!gameId) return json({ error: 'Missing gameId' }, { status: 400 });
        const body = (await request.json()) as {
            playerSlotIndex?: number;
            guesserSlot?: number;
        };
        const slot = body.playerSlotIndex;
        const guesserSlot = body.guesserSlot;
        if (typeof slot !== 'number' || typeof guesserSlot !== 'number') {
            return json({ error: 'playerSlotIndex and guesserSlot required' }, { status: 400 });
        }

        const result = await runGameMutation({
            ports: portsFromPlatform(requirePlatform(platform)),
            gameId,
            viewerSlot: slot,
            mutate: game => {
                if (slot !== game.masterSlotIndex) {
                    return { error: 'Only the Master can score', status: 403 };
                }
                return mutationScore(game, guesserSlot, Date.now());
            },
            notify: 'update'
        });
        return jsonMutationResult(result);
    } catch (error) {
        return handleApiError(error, 'scoring guess', 400);
    }
};
