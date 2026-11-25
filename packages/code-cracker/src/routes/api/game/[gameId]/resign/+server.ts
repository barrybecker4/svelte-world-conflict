import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleApiError } from '#lib/server/api-utils.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { mutationResign } from '#lib/server/mutations.js';
import {
    jsonMutationResult,
    portsFromPlatform,
    runGameMutation
} from '#lib/server/runGameMutation.js';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const gameId = params.gameId;
        if (!gameId) return json({ error: 'Missing gameId' }, { status: 400 });
        const body = (await request.json()) as { playerSlotIndex?: number };
        const slot = body.playerSlotIndex;
        if (typeof slot !== 'number') {
            return json({ error: 'playerSlotIndex required' }, { status: 400 });
        }

        const result = await runGameMutation({
            ports: portsFromPlatform(requirePlatform(platform)),
            gameId,
            viewerSlot: slot,
            mutate: game => mutationResign(game, slot, Date.now()),
            notify: 'update'
        });
        return jsonMutationResult(result);
    } catch (error) {
        return handleApiError(error, 'resigning', 400);
    }
};
