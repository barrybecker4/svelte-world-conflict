import type { RequestHandler } from './$types';
import { handleApiError, parseValidGameIdParam, requirePlatform } from '$lib/server/api-utils';
import { handleActionPost } from '$lib/server/routes/actionPostHandler';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);
        const parsed = parseValidGameIdParam(params.gameId);
        if (!parsed.ok) {
            return parsed.response;
        }
        const body = (await request.json()) as { action: string; playerId: string; data: unknown };
        return handleActionPost({ gameId: parsed.gameId, body, platform: validPlatform });
    } catch (error) {
        return handleApiError(error, 'executing action', { gameId: params.gameId, platform });
    }
};
