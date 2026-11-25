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

export const GET: RequestHandler = async ({ params, url, platform }) => {
    try {
        const gameId = params.gameId;
        if (!gameId) return json({ error: 'Missing gameId' }, { status: 400 });
        const forSlotRaw = url.searchParams.get('slot');
        const forSlot =
            forSlotRaw === null || forSlotRaw === '' ? null : Number.parseInt(forSlotRaw, 10);
        const slot = Number.isFinite(forSlot as number) ? (forSlot as number) : null;

        const result = await runGameMutation({
            ports: portsFromPlatform(requirePlatform(platform)),
            gameId,
            viewerSlot: slot,
            mutate: game => mutationTick(game, Date.now()),
            notify: 'update',
            saveIfChanged: true,
            successEnvelope: false,
            // Match prior GET behavior: deadline side-effects persist, stats come from play POSTs.
            recordCompletion: false
        });
        return jsonMutationResult(result);
    } catch (error) {
        return handleApiError(error, 'loading game');
    }
};
