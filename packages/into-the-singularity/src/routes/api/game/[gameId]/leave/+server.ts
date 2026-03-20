import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleApiError, requirePlatform, validateGameId } from '$lib/server/api-utils';
import { handleLeaveGame, type LeaveGameBody } from '$lib/server/routes/leaveHandler';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);
        const { gameId } = params;
        const body = (await request.json()) as LeaveGameBody;

        const validGameId = validateGameId(gameId);
        if (!validGameId) {
            return json({ error: `Invalid game ID format: ${gameId}` }, { status: 400 });
        }

        return handleLeaveGame(body, validGameId, validPlatform);
    } catch (error) {
        return handleApiError(error, 'quitting game', { gameId: params.gameId, platform });
    }
};
