import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { placeWithRetry } from '$lib/server/mutateWithRetry';
import { jsonFromMutateOutcome } from '$lib/server/mutateHttp';
import { handleApiError } from '$lib/server/api-utils';
import { requirePlatform } from 'multiplayer-framework/server';
import type { PlacementTile } from '$lib/game/types';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const gameId = params.gameId!;
        const body = (await request.json()) as {
            playerSlotIndex?: number;
            placements?: PlacementTile[];
        };
        const slot = body.playerSlotIndex;
        if (slot == null || !Array.isArray(body.placements)) {
            return json({ error: 'playerSlotIndex and placements required' }, { status: 400 });
        }

        const storage = GameStorage.create(requirePlatform(platform));
        const outcome = await placeWithRetry(storage, gameId, slot, body.placements);
        return jsonFromMutateOutcome(outcome, {
            slot,
            gameId,
            removeFromLobbyWhenCompleted: true
        });
    } catch (error) {
        return handleApiError(error, 'placing tiles');
    }
};
