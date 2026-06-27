/**
 * End turn endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { TurnManager } from '$lib/game/mechanics/TurnManager';
import { validateAndLoadGame, handleApiError, persistAndBroadcastSnapshot } from '$lib/server/api-utils';
import { executeGameAction } from '$lib/server/executeGameAction';
import { processAiTurns } from '$lib/server/ai/aiTurnProcessingUtils';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId: string };

        const validation = await validateAndLoadGame(gameId, platform, true, parseInt(body.playerId));
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState, playerSlot } = validation;

        if (!TurnManager.canEndTurn(gameState, playerSlot)) {
            const credits = gameState.getPlayerCredits(playerSlot);
            if (credits < 0) {
                return json(
                    { error: 'Cannot end turn with negative credits. You must recover or go bankrupt.' },
                    { status: 400 }
                );
            }
            return json({ error: 'Cannot end turn yet' }, { status: 400 });
        }

        const { gameState: stateAfterEndTurn } = await executeGameAction({
            gameId: gameId!,
            game,
            gameState,
            gameStorage,
            platform,
            action: { type: 'endTurn', playerSlot }
        });

        if (stateAfterEndTurn.status === 'COMPLETED') {
            return json({
                success: true,
                gameState: stateAfterEndTurn,
                aiActions: undefined
            });
        }

        const gsAfterEndTurn = GalactopolyGameState.fromJSON(stateAfterEndTurn);
        const { gameState: finalGameState, aiActions, presentation } = await processAiTurns(
            gsAfterEndTurn,
            gameId!,
            gameStorage,
            '[end-turn]',
            platform
        );

        TurnManager.checkAndEndGameIfNeeded(finalGameState);

        const updatedGame = await gameStorage.getGameStrong(gameId!);
        if (updatedGame) {
            await persistAndBroadcastSnapshot(
                gameId!,
                updatedGame,
                finalGameState,
                gameStorage,
                platform
            );
        }

        const finalGameStateJson = finalGameState.toJSON();

        return json({
            success: true,
            gameState: finalGameStateJson,
            aiActions: aiActions.length > 0 ? aiActions : undefined,
            movementReplays: presentation?.movementReplays,
            playerEvent: presentation?.playerEvents
        });
    } catch (error) {
        return handleApiError(error, 'ending turn', { gameId: params.gameId });
    }
};
