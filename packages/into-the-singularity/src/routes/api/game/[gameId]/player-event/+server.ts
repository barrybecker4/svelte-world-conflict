/**
 * Handle player events (disconnects, etc.) from WebSocket worker
 * This endpoint is called by the multiplayer framework when players disconnect
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ params, request }) => {
    try {
        const { gameId } = params;
        const body = await request.json() as { type: string; playerId: string; timestamp: number };

        // For now, we just acknowledge the event
        // In the future, this could handle:
        // - Marking players as disconnected
        // - Implementing grace periods for reconnection
        // - Auto-eliminating disconnected players after timeout
        // - Notifying other players

        logger.info(`[PlayerEvent] Game ${gameId}, Player ${body.playerId}, Event: ${body.type}`);

        return json({
            success: true,
            message: 'Player event acknowledged'
        });
    } catch (error) {
        logger.error('[PlayerEvent] Error handling player event:', error);
        return json({
            success: false,
            error: 'Failed to process player event'
        }, { status: 500 });
    }
};

