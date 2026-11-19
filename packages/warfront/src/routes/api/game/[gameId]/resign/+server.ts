import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { WarfrontRoomClient } from '#lib/server/room/WarfrontRoomClient.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { apiErrorFromRoomFailure } from '#lib/server/room/roomClientError.js';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { slotIndex?: number };
        const { slotIndex } = body;

        if (typeof slotIndex !== 'number') {
            return json({ error: 'slotIndex is required' }, { status: 400 });
        }

        const roomClient = WarfrontRoomClient.create(platform);
        await roomClient.resign(gameId, slotIndex);

        return json({ success: true });
    } catch (error) {
        return handleApiError(
            apiErrorFromRoomFailure(error, 'WarfrontRoom') ?? error,
            'resigning from game'
        );
    }
};
