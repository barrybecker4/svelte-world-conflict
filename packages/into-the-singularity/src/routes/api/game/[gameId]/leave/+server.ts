import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleApiError, parseValidGameIdParam, requirePlatform } from '$lib/server/api-utils';
import { handleLeaveGame, type LeaveGameBody } from '$lib/server/routes/leaveHandler';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);
        const parsed = parseValidGameIdParam(params.gameId);
        if (!parsed.ok) {
            return parsed.response;
        }
        const body = (await request.json()) as LeaveGameBody;

        return handleLeaveGame(body, parsed.gameId, validPlatform);
    } catch (error) {
        return handleApiError(error, 'quitting game', { gameId: params.gameId, platform });
    }
};
