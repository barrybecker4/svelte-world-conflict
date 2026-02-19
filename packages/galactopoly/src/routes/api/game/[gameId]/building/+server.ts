/**
 * Build colonies/cities endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { BuildingManager } from '$lib/game/mechanics/BuildingManager';
import { validateAndLoadGame, saveGameState, handleApiError } from '$lib/server/api-utils';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as {
            playerId: string;
            propertyId: number;
            action: 'buildColony' | 'buildCity' | 'sellBuilding';
        };

        // Validate and load game
        const validation = await validateAndLoadGame(gameId, platform, false);
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState } = validation;
        const playerSlot = parseInt(body.playerId);

        // Build colony, build city, or sell building
        let result;
        if (body.action === 'buildColony') {
            result = BuildingManager.buildColony(gameState, playerSlot, body.propertyId);
        } else if (body.action === 'buildCity') {
            result = BuildingManager.buildCity(gameState, playerSlot, body.propertyId);
        } else if (body.action === 'sellBuilding') {
            result = BuildingManager.sellBuilding(gameState, playerSlot, body.propertyId);
        } else {
            return json({ error: 'Invalid action' }, { status: 400 });
        }

        if (!result.success) {
            return json({ error: result.error }, { status: 400 });
        }

        // Save game state
        await saveGameState(game, gameState, gameStorage);

        return json({
            success: true,
            cost: result.cost,
            amount: result.amount || result.cost,
            gameState: game.gameState
        });
    } catch (error) {
        return handleApiError(error, 'building/selling colony/city');
    }
};
