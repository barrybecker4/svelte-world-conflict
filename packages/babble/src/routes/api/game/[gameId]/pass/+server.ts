import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { passWithRetry } from '$lib/server/mutateWithRetry';
import { jsonFromMutateOutcome } from '$lib/server/mutateHttp';
import { handleApiError } from '$lib/server/api-utils';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const gameId = params.gameId!;
        const body = (await request.json()) as { playerSlotIndex?: number };
        const slot = body.playerSlotIndex;
        if (slot == null) {
            return json({ error: 'playerSlotIndex required' }, { status: 400 });
        }

        const storage = GameStorage.create(requirePlatform(platform));
        const outcome = await passWithRetry(storage, gameId, slot);
        return jsonFromMutateOutcome(outcome, {
            slot,
            gameId,
            removeFromLobbyWhenCompleted: true
        });
    } catch (error) {
        return handleApiError(error, 'passing');
    }
};
