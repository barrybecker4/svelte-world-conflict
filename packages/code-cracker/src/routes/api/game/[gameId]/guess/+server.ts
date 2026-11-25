import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleApiError } from '#lib/server/api-utils.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { mutationGuess } from '#lib/server/mutations.js';
import {
    jsonMutationResult,
    portsFromPlatform,
    runGameMutation
} from '#lib/server/runGameMutation.js';
import type { ColorIndex } from '#lib/game/types.js';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const gameId = params.gameId;
        if (!gameId) return json({ error: 'Missing gameId' }, { status: 400 });
        const body = (await request.json()) as {
            playerSlotIndex?: number;
            pegs?: ColorIndex[];
        };
        const slot = body.playerSlotIndex;
        if (typeof slot !== 'number') {
            return json({ error: 'playerSlotIndex required' }, { status: 400 });
        }
        if (!Array.isArray(body.pegs)) {
            return json({ error: 'pegs required' }, { status: 400 });
        }

        const result = await runGameMutation({
            ports: portsFromPlatform(requirePlatform(platform)),
            gameId,
            viewerSlot: slot,
            mutate: game => mutationGuess(game, slot, body.pegs!, Date.now()),
            notify: 'update'
        });
        return jsonMutationResult(result);
    } catch (error) {
        return handleApiError(error, 'submitting guess', 400);
    }
};
