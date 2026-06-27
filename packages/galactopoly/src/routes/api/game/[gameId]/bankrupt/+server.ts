/**
 * Bankruptcy endpoint - allows a player to resign from the game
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

        const validation = await validateAndLoadGame(gameId, platform, false);
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState } = validation;
        const playerSlot = parseInt(body.playerId);

        const player = gameState.getPlayerBySlot(playerSlot);
        if (!player) {
            return json({ error: 'Player not found' }, { status: 404 });
        }

        if (gameState.isPlayerEliminated(playerSlot)) {
            return json({ error: 'Player is already eliminated' }, { status: 400 });
        }

        const { gameState: stateAfterBankrupt } = await executeGameAction({
            gameId: gameId!,
            game,
            gameState,
            gameStorage,
            platform,
            action: { type: 'bankrupt', playerSlot }
        });

        if (stateAfterBankrupt.status === 'COMPLETED') {
            return json({
                success: true,
                gameState: stateAfterBankrupt,
                aiActions: undefined
            });
        }

        const gsAfterBankrupt = GalactopolyGameState.fromJSON(stateAfterBankrupt);
        const { gameState: finalGameState, aiActions, presentation } = await processAiTurns(
            gsAfterBankrupt,
            gameId!,
            gameStorage,
            '[bankrupt]',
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

        return json({
            success: true,
            gameState: finalGameState.toJSON(),
            aiActions: aiActions.length > 0 ? aiActions : undefined,
            movementReplays: presentation?.movementReplays,
            playerEvent: presentation?.playerEvents
        });
    } catch (error) {
        return handleApiError(error, 'processing bankruptcy');
    }
};
