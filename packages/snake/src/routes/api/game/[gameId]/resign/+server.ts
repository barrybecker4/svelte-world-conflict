import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { SnakeRoomClient } from '#lib/server/room/SnakeRoomClient.js';
import { handleApiError } from '#lib/server/api/index.js';
import { apiErrorFromRoomFailure } from '#lib/server/room/roomClientError.js';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { slotIndex?: number };
        const { slotIndex } = body;

        if (typeof slotIndex !== 'number') {
            return json({ error: 'slotIndex is required' }, { status: 400 });
        }

        const roomClient = SnakeRoomClient.create(platform);
        await roomClient.resign(gameId, slotIndex);

        return json({ success: true });
    } catch (error) {
        return handleApiError(
            apiErrorFromRoomFailure(error, 'SnakeRoom') ?? error,
            'resigning from game'
        );
    }
};
