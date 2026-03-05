/**
 * API route for game actions (budget updates, time votes, investment orders, bankruptcy)
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifications';
import {
    getHumanPlayerIds,
    handleApiError,
    requirePlatform,
    saveGameWithConflictHandling,
    serializeGameStateForResponse
} from '$lib/server/api-utils';
import { executeAction } from '$lib/server/routes/actionHandlers';
import {
    getGameState,
    processGameTick,
    refreshGameLoopCacheAfterExternalSave
} from '$lib/server/game/GameLoopService';
import type { GameRecord } from '$lib/game/types';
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
            logger.warn(`[action] Game not found: gameId=${gameId}`);
            return json({ error: 'Game not found' }, { status: 404 });
        }

        const expectedLastUpdateAt = game.lastUpdateAt || 0;
        const result = executeAction({ game, playerId, action: action as any, data });
        if (typeof result === 'string') {
            const status = result.includes('not found') ? 404 : result.includes('Invalid') ? 400 : 403;
            if (status === 404) {
                logger.warn(`[action] ${action} rejected: ${result} gameId=${gameId} playerId=${playerId}`);
            }
            return json({ error: result }, { status });
        }

        const conflictResponse = await saveGameWithConflictHandling(storage, game, expectedLastUpdateAt);
        if (conflictResponse) return conflictResponse;

        refreshGameLoopCacheAfterExternalSave(gameId, game, storage);

        let gameStatePayload: import('$lib/game/types').GameStateData | undefined;
        if (action === 'policy_vote') {
            await processGameTick(gameId, storage);
            const stateForResponse = getGameState(gameId);
            if (stateForResponse) {
                const humanIds = getHumanPlayerIds(game);
                gameStatePayload = serializeGameStateForResponse(stateForResponse, humanIds);
            }
            fireGameUpdateNotification(game, gameId);
        } else {
            fireGameUpdateNotification(game, gameId);
        }

        const payload =
            result && typeof result === 'object' && 'assetTrade' in result
                ? { success: true as const, assetTrade: result.assetTrade }
                : { success: true as const };
        if (gameStatePayload) {
            (payload as Record<string, unknown>).gameState = gameStatePayload;
        }
        return json(payload);
    } catch (error) {
        return handleApiError(error, 'executing action', { gameId: params.gameId, platform });
    }
};

function fireGameUpdateNotification(game: GameRecord, gameId: string): void {
    const promise = WebSocketNotifications.gameUpdate(game);
    promise.catch(error => {
        const isIgnorable =
            error instanceof Error &&
            (error.name === 'AbortError' || error.message.includes('fetch failed'));
        if (!isIgnorable) {
            logger.error(`Unexpected error in notification for game ${gameId}:`, error);
        }
    });
}
