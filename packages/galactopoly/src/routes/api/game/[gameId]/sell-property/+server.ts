/**
 * Sell property to bank endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { PropertyManager } from '$lib/game/mechanics/PropertyManager';
import { validateAndLoadGame, saveGameState, handleApiError } from '$lib/server/api-utils';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId: string; propertyId: number };

        // Validate and load game
        const validation = await validateAndLoadGame(gameId, platform, true, parseInt(body.playerId));
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState, playerSlot } = validation;

        // Sell property to bank
        const result = PropertyManager.sellPropertyToBank(gameState, playerSlot, body.propertyId);

        if (!result.success) {
            return json({ error: result.error }, { status: 400 });
        }

        // Clear timer if credits are now non-negative
        if (gameState.getPlayerCredits(playerSlot) >= 0) {
            gameState.clearNegativeCreditsTimer(playerSlot);
        }

        // Save game state
        await saveGameState(game, gameState, gameStorage);

        return json({
            success: true,
            amount: result.amount,
            gameState: game.gameState
        });
    } catch (error) {
        return handleApiError(error, 'selling property');
    }
};
