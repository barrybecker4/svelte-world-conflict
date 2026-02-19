import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GameState } from '$lib/game/state/GameState';
import { CommandProcessor } from '$lib/game/commands';
import { handleApiError } from '$lib/server/api-utils';
import { flushPendingUpdate } from '$lib/server/storage/PendingGameUpdates';
import {
    type EndTurnRequest,
    validateRequest,
    parsePlayerId,
    validatePlayerTurn,
    processPendingMoves,
    executeEndTurnCommand,
    runPostHumanTurn
} from '$lib/server/endTurnHandlers';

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

        const gameStorage = GameStorage.create(platform!);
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

        const player = turnValidation.player!;
        const commandProcessor = new CommandProcessor();

        const movesResult = processPendingMoves(moves, gameState, player, commandProcessor);
        if (movesResult.error) {
            return json({ error: movesResult.error.message }, { status: movesResult.error.status });
        }

        const { gameState: stateAfterMoves, lastAttackSequence, turnMoves } = movesResult.result!;
        const endTurnResult = executeEndTurnCommand(stateAfterMoves, player, commandProcessor);
        if (endTurnResult.error) {
            return json({ error: endTurnResult.error.message }, { status: endTurnResult.error.status });
        }

        const { finalGameState, replayData } = await runPostHumanTurn(
            game,
            endTurnResult.stateAfterHuman!,
            lastAttackSequence,
            turnMoves,
            gameStorage,
            gameId!,
            platform!
        );

        const gameStatePayload = finalGameState.toJSON();
        if (replayData) {
            gameStatePayload.turnMoves = replayData.turnMoves;
        }

        const response: {
            success: boolean;
            gameState: unknown;
            message: string;
            turnTransition: boolean;
            gameStateAfterHuman?: unknown;
        } = {
            success: true,
            gameState: gameStatePayload,
            message: 'Turn ended successfully',
            turnTransition: true
        };
        if (replayData) {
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
