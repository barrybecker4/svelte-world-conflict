import { json, type RequestHandler } from '@sveltejs/kit';
import { handleApiError, requirePlatform } from '#lib/server/api-utils.js';

export function handleGameIdPostRoute(
    operation: string,
    handle: (ctx: { gameId: string; platform: App.Platform; request: Request }) => Promise<Response>
): RequestHandler {
    return async ({ params, platform, request }) => {
        try {
            const gameId = params.gameId;
            if (!gameId) {
                return json({ error: 'Game ID is required' }, { status: 400 });
            }
            const validPlatform = requirePlatform(platform);
            return await handle({ gameId, platform: validPlatform, request });
        } catch (error) {
            return handleApiError(error, operation);
        }
    };
}
