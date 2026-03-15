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
    actionErrorToStatus,
    buildActionPayload,
    parseActionType
} from '$lib/server/routes/actionRouteHelpers';
import {
    getGameState,
    processGameTick,
    refreshGameLoopCacheAfterExternalSave
} from '$lib/server/game/GameLoopService';
import type { GameRecord, GameStateData } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);
        const { gameId } = params;
        const body = (await request.json()) as { action: string; playerId: string; data: unknown };
        const { action, playerId, data } = body;

        const actionType = parseActionType(action);
        if (!actionType) {
            return json({ error: `Invalid action: ${action}` }, { status: 400 });
        }

        const storage = GameStorage.create(validPlatform);
        const game = await storage.getGame(gameId);

        if (!game || !game.gameState) {
            logger.warn(`[action] Game not found: gameId=${gameId}`);
            return json({ error: 'Game not found' }, { status: 404 });
        }

        const expectedLastUpdateAt = game.lastUpdateAt || 0;
        const result = executeAction({ game, playerId, action: actionType, data });

        if (typeof result === 'string') {
            const status = actionErrorToStatus(result);
            if (status === 404) {
                logger.warn(`[action] ${action} rejected: ${result} gameId=${gameId} playerId=${playerId}`);
            }
            return json({ error: result }, { status });
        }

        let conflictResponse = await saveGameWithConflictHandling(storage, game, expectedLastUpdateAt);
        if (conflictResponse?.status === 409) {
            const freshGame = await storage.getGame(gameId);
            if (freshGame?.gameState) {
                const retryResult = executeAction({
                    game: freshGame,
                    playerId,
                    action: actionType,
                    data
                });
                if (typeof retryResult !== 'string') {
                    conflictResponse = await saveGameWithConflictHandling(
                        storage,
                        freshGame,
                        freshGame.lastUpdateAt || 0
                    );
                    if (!conflictResponse) {
                        refreshGameLoopCacheAfterExternalSave(gameId, freshGame, storage);
                        const gameStatePayload = await getGameStatePayloadForPolicyVote(
                            actionType,
                            gameId,
                            freshGame,
                            storage
                        );
                        fireGameUpdateNotification(freshGame, gameId);
                        const payload = buildActionPayload(retryResult, gameStatePayload);
                        return json(payload);
                    }
                }
            }
            return conflictResponse;
        }
        if (conflictResponse) return conflictResponse;

        refreshGameLoopCacheAfterExternalSave(gameId, game, storage);

        const gameStatePayload = await getGameStatePayloadForPolicyVote(actionType, gameId, game, storage);
        fireGameUpdateNotification(game, gameId);

        const payload = buildActionPayload(result, gameStatePayload);
        return json(payload);
    } catch (error) {
        return handleApiError(error, 'executing action', { gameId: params.gameId, platform });
    }
};

async function getGameStatePayloadForPolicyVote(
    actionType: string,
    gameId: string,
    game: GameRecord,
    storage: GameStorage
): Promise<GameStateData | undefined> {
    if (actionType !== 'policy_vote') return undefined;
    await processGameTick(gameId, storage);
    const stateForResponse = getGameState(gameId);
    if (!stateForResponse) return undefined;
    const humanIds = getHumanPlayerIds(game);
    return serializeGameStateForResponse(stateForResponse, humanIds);
}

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
