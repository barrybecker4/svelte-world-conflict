/**
 * Roll dice endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
import { validateAndLoadGame, handleApiError } from '#lib/server/api-utils.js';
import { executeGameAction } from '#lib/server/executeGameAction.js';

function validateDiceRoll(gameState: GalactopolyGameState, playerSlot: number): Response | null {
    const canRollAgain =
        gameState.state.lastDiceRoll?.isDoubles && gameState.state.doublesCount > 0 && gameState.state.doublesCount < 3;

    if (gameState.state.hasRolled && !canRollAgain) {
        return json({ error: 'Already rolled this turn' }, { status: 400 });
    }

    if (gameState.isPlayerInJail(playerSlot)) {
        return json({ error: 'Player is in jail. Use jail action endpoint.' }, { status: 400 });
    }

    return null;
}

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId: string };

        const validation = await validateAndLoadGame(gameId, platform, true, parseInt(body.playerId));
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState, playerSlot } = validation;

        const rollValidation = validateDiceRoll(gameState, playerSlot);
        if (rollValidation) {
            return rollValidation;
        }

        const { result, gameState: stateData } = await executeGameAction({
            gameId: gameId!,
            game,
            gameState,
            gameStorage,
            platform,
            action: { type: 'roll', playerSlot }
        });

        const gs = GalactopolyGameState.fromJSON(stateData);

        return json({
            success: true,
            roll: result.presentation?.rollResult,
            newPosition: gs.getPlayerPosition(playerSlot),
            landingAction: result.presentation?.landingAction,
            passedHyperwarp: result.presentation?.passedHyperwarp,
            movementReplays: result.presentation?.movementReplays,
            playerEvent: result.presentation?.playerEvents,
            gameState: stateData
        });
    } catch (error) {
        return handleApiError(error, 'rolling dice');
    }
};
