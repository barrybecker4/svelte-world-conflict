import { json, type RequestHandler } from '@sveltejs/kit';
import { handleApiError, requirePlatform } from '#lib/server/api-utils.js';

export function handleGameIdPostRoute(
    operation: string,
    handle: (ctx: { gameId: string; platform: App.Platform; request: Request; locals: App.Locals }) => Promise<Response>
): RequestHandler {
    return async ({ params, platform, request, locals }) => {
        try {
            const gameId = params.gameId;
            if (!gameId) {
                return json({ error: 'Game ID is required' }, { status: 400 });
            }
            const validPlatform = requirePlatform(platform);
            return await handle({ gameId, platform: validPlatform, request, locals });
        } catch (error) {
            return handleApiError(error, operation);
        }
    };
}
