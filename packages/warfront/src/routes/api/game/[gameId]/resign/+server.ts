import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { WarfrontRoomClient } from '$lib/server/room/WarfrontRoomClient';
import { ApiError, handleApiError } from '$lib/server/api-utils';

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
        if (error instanceof Error) {
            const match = /WarfrontRoom resign failed \((\d+)\)/.exec(error.message);
            if (match) {
                const status = Number(match[1]);
                if (status >= 400 && status < 500) {
                    return handleApiError(new ApiError(error.message, status), 'resigning from game');
                }
            }
        }
        return handleApiError(error, 'resigning from game');
    }
};
