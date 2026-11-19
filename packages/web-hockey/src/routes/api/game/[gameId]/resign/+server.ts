import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { WebHockeyRoomClient } from '#lib/server/room/WebHockeyRoomClient.js';
import { handleApiError } from '#lib/server/api-utils.js';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { slotIndex?: number };
        const { slotIndex } = body;

        if (slotIndex === undefined) {
            return json({ error: 'slotIndex is required' }, { status: 400 });
        }

        const roomClient = WebHockeyRoomClient.create(platform);
        await roomClient.resign(gameId, slotIndex);

        return json({ success: true });
    } catch (error) {
        return handleApiError(error, 'resigning from game');
    }
};
