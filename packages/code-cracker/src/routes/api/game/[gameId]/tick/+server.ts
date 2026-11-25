import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleApiError } from '#lib/server/api-utils.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { mutationTick } from '#lib/server/mutations.js';
import {
    jsonMutationResult,
    portsFromPlatform,
    runGameMutation
} from '#lib/server/runGameMutation.js';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const gameId = params.gameId;
        if (!gameId) return json({ error: 'Missing gameId' }, { status: 400 });
        const body = (await request.json().catch(() => ({}))) as { playerSlotIndex?: number };
        const slot = typeof body.playerSlotIndex === 'number' ? body.playerSlotIndex : null;

        const result = await runGameMutation({
            ports: portsFromPlatform(requirePlatform(platform)),
            gameId,
            viewerSlot: slot,
            mutate: game => mutationTick(game, Date.now()),
            notify: 'update',
            saveIfChanged: true
        });
        return jsonMutationResult(result);
    } catch (error) {
        return handleApiError(error, 'tick');
    }
};
