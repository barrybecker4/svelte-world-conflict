import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { exchangeWithRetry } from '$lib/server/mutateWithRetry';
import { jsonFromMutateOutcome } from '$lib/server/mutateHttp';
import { handleApiError } from '$lib/server/api-utils';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const gameId = params.gameId!;
        const body = (await request.json()) as { playerSlotIndex?: number; tileIds?: string[] };
        const slot = body.playerSlotIndex;
        if (slot == null || !Array.isArray(body.tileIds)) {
            return json({ error: 'playerSlotIndex and tileIds required' }, { status: 400 });
        }

        const storage = GameStorage.create(requirePlatform(platform));
        const outcome = await exchangeWithRetry(storage, gameId, slot, body.tileIds);
        return jsonFromMutateOutcome(outcome, { slot, gameId });
    } catch (error) {
        return handleApiError(error, 'exchanging tiles');
    }
};
