import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { GameState } from '#lib/game/state/GameState.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { flushPendingUpdate } from '#lib/server/storage/PendingGameUpdates.js';
import {
    type EndTurnRequest,
    validateRequest,
    parsePlayerId,
    validatePlayerTurn,
    processPendingMoves,
    executeEndTurnCommand,
    runPostHumanTurn
} from '#lib/server/endTurnHandlers.js';
import { requirePlatform } from 'multiplayer-framework/server';

/**
 * Handle player end turn request
 */
export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const { playerId, moves = [] } = (await request.json()) as EndTurnRequest;

        const validation = validateRequest(gameId, playerId);
        if (validation.error) {
            return json({ error: validation.error }, { status: 400 });
        }

        const gameStorage = GameStorage.create(requirePlatform(platform));
        await flushPendingUpdate(gameId!, gameStorage);

        const game = await gameStorage.getGame(gameId!);
        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        const { playerSlotIndex, error: playerError } = parsePlayerId(playerId!);
        if (playerError) {
            return json({ error: playerError }, { status: 400 });
        }

        const gameState = new GameState(game.worldConflictState);
        const turnValidation = validatePlayerTurn(game, gameState, playerSlotIndex!);
        if (turnValidation.error) {
            return json({ error: turnValidation.error.message }, { status: turnValidation.error.status });
        }

        const movesResult = await processPendingMoves(gameId!, moves, gameState, playerSlotIndex!);
        if (movesResult.error) {
            return json({ error: movesResult.error.message }, { status: movesResult.error.status });
        }

        const { gameState: stateAfterMoves } = movesResult.result!;
        const endTurnResult = await executeEndTurnCommand(gameId!, stateAfterMoves, playerSlotIndex!);
        if (endTurnResult.error) {
            return json({ error: endTurnResult.error.message }, { status: endTurnResult.error.status });
        }

        const { finalGameState, aiReplayMoves } = await runPostHumanTurn(
            game,
            endTurnResult.stateAfterHuman!,
            gameStorage,
            gameId!,
            requirePlatform(platform)
        );

        const response: {
            success: boolean;
            gameState: unknown;
            message: string;
            turnTransition: boolean;
            gameStateAfterHuman?: unknown;
            actionSeq?: number;
            actionsApplied?: number;
            aiReplayMoves?: unknown;
        } = {
            success: true,
            gameState: finalGameState.toJSON(),
            message: 'Turn ended successfully',
            turnTransition: true,
            actionSeq: finalGameState.toJSON().actionSeq,
            actionsApplied: moves.length + 1
        };
        if (aiReplayMoves?.length) {
            response.aiReplayMoves = aiReplayMoves;
            response.gameStateAfterHuman = endTurnResult.stateAfterHuman!.toJSON();
        }
        return json(response);
    } catch (error) {
        return handleApiError(error, `ending turn in game ${params.gameId}`, {
            platform,
            gameId: params.gameId
        });
    }
};
