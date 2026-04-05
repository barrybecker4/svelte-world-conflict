import type { RequestHandler } from './$types';
import { logger } from 'multiplayer-framework/shared';
import { handleReconnect, handleDisconnect } from '$lib/server/routes/playerEventHandler';
import { parsePlayerEventRequest } from '$lib/server/routes/playerEventRequest';
import { handleGameIdPostRoute } from '$lib/server/routes/gameRouteShell';

export const POST: RequestHandler = handleGameIdPostRoute(
    'handling player event',
    async ({ gameId, platform, request }) => {
        const parsed = parsePlayerEventRequest(await request.json());
        if (!parsed.ok) {
            return parsed.response;
        }
        const body = parsed.body;

        logger.info(`[PlayerEvent] Game ${gameId}, Player ${body.playerId}, Event: ${body.type}`);

        if (body.type === 'reconnect') {
            return await handleReconnect(platform, gameId, body.playerId);
        }
        return await handleDisconnect(platform, gameId, body.playerId);
    }
);
