/**
 * Handle player events (disconnects, reconnects) from WebSocket worker or client
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { logger } from 'multiplayer-framework/shared';
import { handleApiError, requirePlatform, validateGameId } from '$lib/server/api-utils';
import { handleReconnect, handleDisconnect } from '$lib/server/routes/playerEventHandler';

interface PlayerEventRequest {
    type: 'disconnect' | 'reconnect' | 'idle';
    playerId: string;
    timestamp: number;
}

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);
        const gameId = params.gameId;
        const validGameId = validateGameId(gameId);
        if (!validGameId) {
            return json({ error: `Invalid game ID format: ${gameId}` }, { status: 400 });
        }

        const body = (await request.json()) as PlayerEventRequest;
        logger.info(`[PlayerEvent] Game ${gameId}, Player ${body.playerId}, Event: ${body.type}`);

        if (!body.playerId) {
            return json({ error: 'playerId is required' }, { status: 400 });
        }

        if (body.type === 'reconnect') {
            return await handleReconnect(validPlatform, validGameId, body.playerId);
        }
        if (body.type === 'disconnect') {
            return await handleDisconnect(validPlatform, validGameId, body.playerId);
        }

        return json({ success: true, message: 'Player event acknowledged' });
    } catch (error) {
        return handleApiError(error, 'handling player event', { gameId: params.gameId, platform });
    }
};
