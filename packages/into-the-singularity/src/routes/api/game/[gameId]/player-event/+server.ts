import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { logger } from 'multiplayer-framework/shared';
import { handleReconnect, handleDisconnect } from '$lib/server/routes/playerEventHandler';
import { handleGameIdPostRoute } from '$lib/server/routes/gameRouteShell';

type PlayerEventType = 'disconnect' | 'reconnect';

interface PlayerEventRequest {
    type: string;
    playerId: string;
    timestamp: number;
}

function isPlayerEventType(value: string): value is PlayerEventType {
    return value === 'disconnect' || value === 'reconnect';
}

export const POST: RequestHandler = handleGameIdPostRoute(
    'handling player event',
    async ({ gameId, platform, request }) => {
        const body = (await request.json()) as PlayerEventRequest;
        if (!body.playerId) {
            return json({ error: 'playerId is required' }, { status: 400 });
        }
        if (!isPlayerEventType(body.type)) {
            return json({ error: 'Invalid event type' }, { status: 400 });
        }

        logger.info(`[PlayerEvent] Game ${gameId}, Player ${body.playerId}, Event: ${body.type}`);

        if (body.type === 'reconnect') {
            return await handleReconnect(platform, gameId, body.playerId);
        }
        return await handleDisconnect(platform, gameId, body.playerId);
    }
);
