import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleApiError } from '#lib/server/api-utils.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { mutationLockSecret, mutationSetSecret } from '#lib/server/mutations.js';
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
            mutate: game => {
                if (game.status !== 'ACTIVE') {
                    return { error: 'Game is not active', status: 400 };
                }
                if (slot !== game.masterSlotIndex) {
                    return { error: 'Only the Master can lock the secret', status: 403 };
                }
                return mutationLockSecret(mutationSetSecret(game, body.pegs!), Date.now());
            },
            notify: 'update'
        });
        return jsonMutationResult(result);
    } catch (error) {
        return handleApiError(error, 'locking secret', 400);
    }
};
