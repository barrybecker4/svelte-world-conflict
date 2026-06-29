import { json } from '@sveltejs/kit';
import { executeAction } from '$lib/server/routes/actionHandlers';
import { buildActionPayload, parseActionType } from '$lib/server/routes/actionRouteHelpers';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { getHumanPlayerIds, saveGameWithConflictHandling, serializeGameStateForResponse } from '$lib/server/api-utils';
import { refreshGameLoopCacheAfterExternalSave } from '$lib/server/game/loop/GameLoopService';
import { broadcastGameAction, broadcastGameSnapshot } from '$lib/server/websocket/gameBroadcast';
import { notifyGameRoom } from '$lib/server/game/room/gameRoomClient';
import type { GameRecord, GameStateData } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';
import { isLocalNodeDev } from '$lib/server/runtimeUtils';
import type { ActionType, ExecuteActionResult } from './actionHandlers';
import type { SingularityWireAction } from '$lib/game/actions/types';
import type { ReduceSingularityResult } from '$lib/game/actions/reduce';

type ActionRequestBody = {
    action: string;
    playerId: string;
    data: unknown;
};

type ActionExecutionContext = {
    gameId: string;
    storage: GameStorage;
    game: GameRecord;
    actionType: ActionType;
    playerId: string;
    data: unknown;
    platform: App.Platform;
};

export async function handleActionPost(params: {
    gameId: string;
    body: ActionRequestBody;
    platform: App.Platform;
}): Promise<Response> {
    const actionType = parseActionType(params.body.action);
    if (!actionType) {
        return json({ error: `Invalid action: ${params.body.action}` }, { status: 400 });
    }

    const storage = GameStorage.create(params.platform);
    const game = await storage.getGame(params.gameId);
    if (!game) {
        logger.warn(`[action] Game not found: gameId=${params.gameId}`);
        return json(
            {
                error: 'Game not found',
                ...(isLocalNodeDev()
                    ? {
                          hint: 'No record in DO or KV. Run the WebSocket worker (npm run dev:websocket), or check that ACTIVE saves mirror to KV in local dev.'
                      }
                    : {})
            },
            { status: 404 }
        );
    }
    if (!game.gameState) {
        logger.warn(`[action] Game state not initialized: gameId=${params.gameId}`);
        return json({ error: 'Game state not initialized' }, { status: 500 });
    }

    return executeAndSaveAction({
        gameId: params.gameId,
        storage,
        game,
        actionType,
        playerId: params.body.playerId,
        data: params.body.data,
        platform: params.platform
    });
}

function jsonForExecuteFailure(
    context: ActionExecutionContext,
    result: Extract<ExecuteActionResult, { ok: false }>
): Response {
    if (result.status === 404) {
        logger.warn(
            `[action] ${context.actionType} rejected: ${result.message} gameId=${context.gameId} playerId=${context.playerId}`
        );
    }
    return json({ error: result.message }, { status: result.status });
}

async function executeAndSaveAction(context: ActionExecutionContext): Promise<Response> {
    const exec = executeAction({
        game: context.game,
        playerId: context.playerId,
        action: context.actionType,
        data: context.data
    });
    if (!exec.ok) {
        return jsonForExecuteFailure(context, exec);
    }

    const conflictResponse = await saveGameWithConflictHandling(
        context.storage,
        context.game,
        context.game.lastUpdateAt || 0
    );
    if (conflictResponse?.status === 409) {
        return retryActionAfterConflict(context);
    }
    if (conflictResponse) {
        return conflictResponse;
    }

    return buildSuccessResponse(
        context.gameId,
        context.storage,
        context.game,
        context.actionType,
        exec,
        context.data,
        context.playerId,
        context.platform
    );
}

/** Single reload + re-execute after optimistic concurrency conflict (not a poll loop). */
async function retryActionAfterConflict(context: ActionExecutionContext): Promise<Response> {
    const freshGame = await context.storage.getGame(context.gameId);
    if (!freshGame?.gameState) {
        return json({ error: 'Failed to save game due to conflict' }, { status: 409 });
    }

    const retryExec = executeAction({
        game: freshGame,
        playerId: context.playerId,
        action: context.actionType,
        data: context.data
    });
    if (!retryExec.ok) {
        return json({ error: retryExec.message }, { status: retryExec.status });
    }

    const retryConflictResponse = await saveGameWithConflictHandling(
        context.storage,
        freshGame,
        freshGame.lastUpdateAt || 0
    );
    if (retryConflictResponse) {
        return retryConflictResponse;
    }

    return buildSuccessResponse(
        context.gameId,
        context.storage,
        freshGame,
        context.actionType,
        retryExec,
        context.data,
        context.playerId,
        context.platform
    );
}

const ACTIONS_RETURNING_GAME_STATE: readonly ActionType[] = ['policy_vote', 'budget_update'];

async function buildSuccessResponse(
    gameId: string,
    storage: GameStorage,
    game: GameRecord,
    actionType: ActionType,
    result: Extract<ExecuteActionResult, { ok: true }>,
    originalActionData: unknown,
    playerId: string,
    platform?: App.Platform
): Promise<Response> {
    refreshGameLoopCacheAfterExternalSave(gameId, game, storage);
    const gameStatePayload = getGameStatePayloadForAction(actionType, game);

    if (game.gameState) {
        game.gameState.actionSeq = (game.gameState.actionSeq ?? 0) + 1;
        const wireAction: SingularityWireAction = {
            type: actionType,
            playerId,
            data: originalActionData
        } as SingularityWireAction;
        const reduceResult: ReduceSingularityResult = {
            presentation: result.assetTrade ? { assetTradeResult: result.assetTrade } : undefined,
            extra: result.assetTrade ? { assetTrade: result.assetTrade } : {}
        };
        broadcastGameAction(gameId, game.gameState, wireAction, reduceResult).catch(() => {});
        broadcastGameSnapshot(gameId, game.gameState, game.players).catch(() => {});
    }

    void notifyGameRoom(gameId, platform);

    const payload = buildActionPayload(result.assetTrade ? { assetTrade: result.assetTrade } : null, gameStatePayload, {
        lastUpdateAt: game.lastUpdateAt,
        players: game.players
    });
    return json(payload);
}

function getGameStatePayloadForAction(
    actionType: ActionType,
    game: GameRecord
): GameStateData | undefined {
    if (!ACTIONS_RETURNING_GAME_STATE.includes(actionType)) {
        return undefined;
    }
    if (!game.gameState) return undefined;
    const humanIds = getHumanPlayerIds(game);
    return serializeGameStateForResponse(game.gameState, humanIds);
}
