/**
 * Mortgage/unmortgage property endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { PropertyManager } from '$lib/game/mechanics/PropertyManager';
import { validateAndLoadGame, saveGameState, handleApiError } from '$lib/server/api-utils';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as {
            playerId: string;
            propertyId: number;
            action: 'mortgage' | 'unmortgage';
        };

        // Validate and load game
        const validation = await validateAndLoadGame(gameId, platform, false);
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState } = validation;
        const playerSlot = parseInt(body.playerId);

        // Mortgage or unmortgage
        let result;
        if (body.action === 'mortgage') {
            result = PropertyManager.mortgageProperty(gameState, playerSlot, body.propertyId);
        } else {
            result = PropertyManager.unmortgageProperty(gameState, playerSlot, body.propertyId);
        }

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
            amount: result.amount || result.cost,
            gameState: game.gameState
        });
    } catch (error) {
        return handleApiError(error, 'mortgaging property');
    }
};
