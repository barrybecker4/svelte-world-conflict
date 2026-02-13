/**
 * API route for game actions (budget updates, time votes, investment orders, bankruptcy)
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, VersionConflictError } from '$lib/server/storage/GameStorage';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifications';
import { handleApiError, requirePlatform } from '$lib/server/api-utils';
import { executeAction } from '$lib/server/routes/actionHandlers';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);
        const { gameId } = params;
        const body = (await request.json()) as {
            action: string;
            playerId: string;
            data: unknown;
        };
        const { action, playerId, data } = body;

        const storage = GameStorage.create(validPlatform);
        const game = await storage.getGame(gameId);

        if (!game || !game.gameState) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        const expectedLastUpdateAt = game.lastUpdateAt || 0;
        const error = executeAction({ game, playerId, action: action as any, data });
        if (error) {
            const status = error.includes('not found') ? 404 : error.includes('Invalid') ? 400 : 403;
            return json({ error }, { status });
        }

        try {
            await storage.saveGame(game, expectedLastUpdateAt);
        } catch (err) {
            if (err instanceof VersionConflictError) {
                return json(
                    {
                        error: 'Game was modified by another request. Please retry.',
                        code: 'VERSION_CONFLICT',
                        expectedLastUpdateAt: err.expectedLastUpdateAt,
                        actualLastUpdateAt: err.actualLastUpdateAt
                    },
                    { status: 409 }
                );
            }
            throw err;
        }

        WebSocketNotifications.gameUpdate(game).catch((err) => {
            if (
                !(err instanceof Error && (err.name === 'AbortError' || err.message.includes('fetch failed')))
            ) {
                logger.error(`Unexpected error in notification for game ${gameId}:`, err);
            }
        });

        return json({ success: true });
    } catch (err) {
        return handleApiError(err, 'executing action', { gameId: params.gameId, platform });
    }
};
