import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { logger } from 'multiplayer-framework/shared';

interface PlayerEventRequest {
    type: 'disconnect' | 'reconnect' | 'idle';
    playerId: string;
    timestamp: number;
}

/**
 * Convention-based endpoint for player events from the WebSocket Durable Object
 * Handles disconnects, reconnects, and other player lifecycle events
 */
export const POST: RequestHandler = async ({ params, request }) => {
    try {
        const gameId = params.gameId;
        if (!gameId) {
            return json({ error: 'Missing gameId' }, { status: 400 });
        }

        const body = (await request.json()) as PlayerEventRequest;
        const { type, playerId } = body;

        logger.debug(`[player-event] Received ${type} event for player ${playerId} in game ${gameId}`);

        if (!playerId) {
            return json({ error: 'Player ID is required' }, { status: 400 });
        }

        switch (type) {
            case 'disconnect':
                return await handlePlayerDisconnect(gameId, playerId);
            case 'reconnect':
                return await handlePlayerReconnect(gameId, playerId);
            case 'idle':
                return await handlePlayerIdle(gameId, playerId);
            default:
                logger.warn(`[player-event] Unknown event type: ${type}`);
                return json({ error: `Unknown event type: ${type}` }, { status: 400 });
        }
    } catch (error) {
        logger.error('[player-event] Error processing player event:', error);
        return json({ error: 'Failed to process player event' }, { status: 500 });
    }
};

/**
 * Handle player disconnect.
 *
 * A dropped WebSocket must NOT eliminate the player. The client deliberately closes its socket
 * whenever the tab is hidden (WebSocketClient visibility handler: switching tabs/apps, locking a
 * phone, laptop sleep) and also drops it on any network blip, then reconnects and refetches state
 * when visible again. Eliminating here turned every brief background into an instant defeat
 * (only guarded by "last move < 5s ago"). Players leave a game only by resigning (quit endpoint).
 */
async function handlePlayerDisconnect(gameId: string, playerId: string): Promise<Response> {
    logger.info(`[disconnect] Player ${playerId} disconnected from game ${gameId}; not eliminating (may reconnect)`);
    return json({
        success: true,
        message: 'Disconnect acknowledged - player not eliminated',
        eliminated: false
    });
}

/**
 * Handle player reconnect - could be used for grace period logic in the future
 */
async function handlePlayerReconnect(gameId: string, playerId: string): Promise<Response> {
    logger.debug(`[reconnect] Player ${playerId} reconnected to game ${gameId}`);
    return json({
        success: true,
        message: 'Reconnect acknowledged (not yet implemented)'
    });
}

/**
 * Handle player idle - could be used for timeout/inactivity logic
 */
async function handlePlayerIdle(gameId: string, playerId: string): Promise<Response> {
    logger.debug(`[idle] Player ${playerId} idle in game ${gameId}`);
    return json({
        success: true,
        message: 'Idle acknowledged (not yet implemented)'
    });
}
