/**
 * Handle player events (disconnects, etc.) from WebSocket worker
 * This endpoint is called by the multiplayer framework when players disconnect
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { logger } from 'multiplayer-framework/shared';
import { GameStorage, VersionConflictError } from '$lib/server/storage/GameStorage';
import { handleApiError, requirePlatform } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifications';

interface PlayerEventRequest {
    type: 'disconnect' | 'reconnect' | 'idle';
    playerId: string;
    timestamp: number;
}

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);
        const { gameId } = params;
        if (!gameId || !gameId.startsWith('its-')) {
            return json({ error: `Invalid game ID format: ${gameId}` }, { status: 400 });
        }

        const body = (await request.json()) as PlayerEventRequest;

        logger.info(`[PlayerEvent] Game ${gameId}, Player ${body.playerId}, Event: ${body.type}`);

        if (!body.playerId) {
            return json({ error: 'playerId is required' }, { status: 400 });
        }

        if (body.type !== 'disconnect') {
            return json({ success: true, message: 'Player event acknowledged' });
        }

        const storage = GameStorage.create(validPlatform);
        const game = await storage.getGame(gameId);
        if (!game) {
            return json({ success: true, message: 'Game not found (ignored)' });
        }

        const beforeCount = game.players.length;
        game.players = game.players.filter((p) => p.playerId !== body.playerId);
        const removed = game.players.length !== beforeCount;

        const remainingHumans = game.players.filter((p) => !p.isAI).length;

        // If all humans leave a pending game, delete it (counts as abandoned).
        if (game.status === 'PENDING' && remainingHumans === 0) {
            await storage.deleteGame(gameId);
            return json({
                success: true,
                removed,
                message: 'All humans left pending game; game deleted'
            });
        }

        // If all humans leave an active game, mark it complete.
        if (game.status === 'ACTIVE' && remainingHumans === 0) {
            game.status = 'COMPLETED';
            game.completedAt = Date.now();
        }

        const expectedLastUpdateAt = game.lastUpdateAt || 0;
        try {
            await storage.saveGame(game, expectedLastUpdateAt);
        } catch (error) {
            if (error instanceof VersionConflictError) {
                return json(
                    {
                        error: 'Game was modified by another request. Please retry.',
                        code: 'VERSION_CONFLICT',
                        expectedLastUpdateAt: error.expectedLastUpdateAt,
                        actualLastUpdateAt: error.actualLastUpdateAt
                    },
                    { status: 409 }
                );
            }
            throw error;
        }

        // Fire-and-forget update so spectators see the final state / completion.
        WebSocketNotifications.gameUpdate(game).catch(() => {});

        return json({
            success: true,
            removed,
            remainingHumans,
            status: game.status,
            message: 'Player event processed'
        });
    } catch (error) {
        logger.error('[PlayerEvent] Error handling player event:', error);
        return handleApiError(error, 'handling player event', { gameId: params.gameId, platform });
    }
};
