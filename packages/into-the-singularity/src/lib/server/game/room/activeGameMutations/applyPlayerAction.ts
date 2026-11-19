import { executeAction } from '#lib/server/routes/actionHandlers.js';
import { buildActionPayload, parseActionType } from '#lib/server/routes/actionRouteHelpers.js';
import { getHumanPlayerIds, serializeGameStateForResponse } from '#lib/server/api-utils.js';
import { buildPolicySyncPresentationAfterVote } from '#lib/game/state/policySyncPresentation.js';
import type { GameStorage } from '#lib/server/storage/GameStorage.js';
import type { ActionType, ExecuteActionResult } from '#lib/server/routes/actionHandlers.js';
import type { SingularityWireAction } from '#lib/game/actions/types.js';
import type { ReduceSingularityResult } from '#lib/game/actions/reduce.js';
import { VersionConflictError } from '#lib/server/storage/GameStorage.js';
import { logger } from 'multiplayer-framework/shared';
import { persistMutationWithAction } from './persistAndBroadcast';
import type { MutationLoopContext, MutationResult } from './types';

const ACTIONS_RETURNING_GAME_STATE: readonly ActionType[] = ['policy_vote', 'budget_update'];

export type ActionRequestBody = {
    action: string;
    playerId: string;
    data: unknown;
};

export async function applyPlayerAction(
    loop: MutationLoopContext,
    gameStorage: GameStorage,
    workerUrl: string | undefined,
    body: ActionRequestBody
): Promise<MutationResult> {
    const actionType = parseActionType(body.action);
    if (!actionType) {
        return { ok: false, status: 400, body: { error: `Invalid action: ${body.action}` } };
    }

    const gameRecord = loop.gameRecord;
    gameRecord.gameState = loop.state;

    const first = runExecuteAction(gameRecord, body.playerId, actionType, body.data);
    if (!first.ok) {
        return execFailure(actionType, gameRecord.gameId, body.playerId, first);
    }

    try {
        await persistPlayerAction(loop, gameStorage, workerUrl, actionType, body, first);
    } catch (error) {
        if (!(error instanceof VersionConflictError)) {
            throw error;
        }
        const retry = await retryAfterConflict(loop, gameStorage, workerUrl, body, actionType);
        if (retry) return retry;
        return { ok: false, status: 409, body: { error: 'Failed to save game due to conflict' } };
    }

    return buildActionSuccessResult(actionType, loop, first);
}

async function persistPlayerAction(
    loop: MutationLoopContext,
    gameStorage: GameStorage,
    workerUrl: string | undefined,
    actionType: ActionType,
    body: ActionRequestBody,
    exec: Extract<ExecuteActionResult, { ok: true }>
): Promise<void> {
    const wireAction: SingularityWireAction = {
        type: actionType,
        playerId: body.playerId,
        data: body.data
    } as SingularityWireAction;
    const policyPresentation =
        actionType === 'policy_vote'
            ? buildPolicySyncPresentationAfterVote(loop.state, loop.gameRecord.players)
            : undefined;
    const presentation =
        policyPresentation || exec.assetTrade
            ? {
                  ...(policyPresentation ?? {}),
                  ...(exec.assetTrade ? { assetTradeResult: exec.assetTrade } : {})
              }
            : undefined;
    const reduceResult: ReduceSingularityResult = {
        presentation,
        extra: exec.assetTrade ? { assetTrade: exec.assetTrade } : {}
    };
    await persistMutationWithAction(loop, gameStorage, workerUrl, wireAction, reduceResult);
}

async function retryAfterConflict(
    loop: MutationLoopContext,
    gameStorage: GameStorage,
    workerUrl: string | undefined,
    body: ActionRequestBody,
    actionType: ActionType
): Promise<MutationResult | null> {
    const fresh = await gameStorage.getGame(loop.gameRecord.gameId);
    if (!fresh?.gameState) return null;

    loop.gameRecord = fresh;
    loop.state = fresh.gameState;
    loop.gameRecord.gameState = loop.state;

    const retryExec = runExecuteAction(loop.gameRecord, body.playerId, actionType, body.data);
    if (!retryExec.ok) {
        return { ok: false, status: retryExec.status, body: { error: retryExec.message } };
    }

    try {
        await persistPlayerAction(loop, gameStorage, workerUrl, actionType, body, retryExec);
    } catch {
        return null;
    }

    return buildActionSuccessResult(actionType, loop, retryExec);
}

function runExecuteAction(
    game: import('#lib/game/types.js').GameRecord,
    playerId: string,
    action: ActionType,
    data: unknown
): ExecuteActionResult {
    return executeAction({ game, playerId, action, data });
}

function execFailure(
    actionType: ActionType,
    gameId: string,
    playerId: string,
    result: Extract<ExecuteActionResult, { ok: false }>
): MutationResult {
    if (result.status === 404) {
        logger.warn(
            `[applyPlayerAction] ${actionType} rejected: ${result.message} gameId=${gameId} playerId=${playerId}`
        );
    }
    return { ok: false, status: result.status, body: { error: result.message } };
}

function buildActionSuccessResult(
    actionType: ActionType,
    loop: MutationLoopContext,
    exec: Extract<ExecuteActionResult, { ok: true }>
): MutationResult {
    const gameStatePayload = getGameStatePayloadForAction(actionType, loop);
    const payload = buildActionPayload(exec.assetTrade ? { assetTrade: exec.assetTrade } : null, gameStatePayload, {
        lastUpdateAt: loop.gameRecord.lastUpdateAt,
        players: loop.gameRecord.players
    });
    return { ok: true, status: 200, body: payload };
}

function getGameStatePayloadForAction(
    actionType: ActionType,
    loop: MutationLoopContext
): import('#lib/game/types.js').GameStateData | undefined {
    if (!ACTIONS_RETURNING_GAME_STATE.includes(actionType)) {
        return undefined;
    }
    const humanIds = getHumanPlayerIds(loop.gameRecord);
    return serializeGameStateForResponse(loop.state, humanIds);
}
