import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleApiError } from '#lib/server/api-utils.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { movePlayerToEmptySeat } from '#lib/game/seatMove.js';
import { jsonMutationResult, portsFromPlatform, runGameMutation } from '#lib/server/runGameMutation.js';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const gameId = params.gameId;
        if (!gameId) return json({ error: 'Missing gameId' }, { status: 400 });
        const body = (await request.json()) as { playerSlotIndex?: number; targetSlotIndex?: number };
        const fromSlot = body.playerSlotIndex;
        const toSlot = body.targetSlotIndex;
        if (typeof fromSlot !== 'number' || typeof toSlot !== 'number') {
            return json({ error: 'playerSlotIndex and targetSlotIndex required' }, { status: 400 });
        }

        const result = await runGameMutation({
            ports: portsFromPlatform(requirePlatform(platform)),
            gameId,
            viewerSlot: toSlot,
            notify: 'update',
            mutate: game => {
                const moved = movePlayerToEmptySeat(game, fromSlot, toSlot);
                if (!moved.ok) {
                    return { error: moved.error, status: 400 };
                }
                return game;
            }
        });
        return jsonMutationResult(result);
    } catch (error) {
        return handleApiError(error, 'moving seat');
    }
};
