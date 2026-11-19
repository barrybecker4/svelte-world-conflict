import type { RequestHandler } from './$types';
import { logger } from 'multiplayer-framework/shared';
import { handlePlayerEventPost } from '#lib/server/routes/playerEventPostHandler.js';
import { parsePlayerEventRequest } from '#lib/server/routes/playerEventRequest.js';
import { handleGameIdPostRoute } from '#lib/server/routes/gameRouteShell.js';

export const POST: RequestHandler = handleGameIdPostRoute(
    'handling player event',
    async ({ gameId, platform, request }) => {
        const parsed = parsePlayerEventRequest(await request.json());
        if (!parsed.ok) {
            return parsed.response;
        }
        const body = parsed.body;

        logger.info(`[PlayerEvent] Game ${gameId}, Player ${body.playerId}, Event: ${body.type}`);

        return handlePlayerEventPost({ gameId, body, platform });
    }
);
