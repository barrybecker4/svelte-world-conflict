import type { RequestHandler } from '@sveltejs/kit';
import { handleApiError, parseValidGameIdParam, requirePlatform } from '#lib/server/api-utils.js';

export function handleGameIdRoute(
    operation: string,
    handle: (ctx: { gameId: string; platform: App.Platform }) => Promise<Response>
): RequestHandler {
    return async ({ params, platform }) => {
        try {
            const validPlatform = requirePlatform(platform);
            const parsed = parseValidGameIdParam(params.gameId);
            if (!parsed.ok) {
                return parsed.response;
            }
            return await handle({ gameId: parsed.gameId, platform: validPlatform });
        } catch (error) {
            return handleApiError(error, operation, { gameId: params.gameId, platform });
        }
    };
}

export function handleGameIdPostRoute(
    operation: string,
    handle: (ctx: { gameId: string; platform: App.Platform; request: Request }) => Promise<Response>
): RequestHandler {
    return async ({ params, platform, request }) => {
        try {
            const validPlatform = requirePlatform(platform);
            const parsed = parseValidGameIdParam(params.gameId);
            if (!parsed.ok) {
                return parsed.response;
            }
            return await handle({ gameId: parsed.gameId, platform: validPlatform, request });
        } catch (error) {
            return handleApiError(error, operation, { gameId: params.gameId, platform });
        }
    };
}
