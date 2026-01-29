/**
 * Pay rent endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { RentCalculator } from '$lib/game/mechanics/RentCalculator';
import { getPropertyName, getPropertyByAnyType } from '$lib/game/mechanics/propertyUtils';
import { formatCredits } from '$lib/utils/formatUtils';
import { formatPlayerNameForLog, formatPropertyNameForLog } from '$lib/utils/logMessageUtils';
import { validateAndLoadGame, saveGameState, notifyGameUpdate, createPlayerEvent, handleApiError } from '$lib/server/api-utils';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId: string; propertyId: number; diceRoll?: number };

        // Validate and load game
        const validation = await validateAndLoadGame(gameId, platform, false);
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState } = validation;
        const playerSlot = parseInt(body.playerId);

        // Validate turn
        if (gameState.currentPlayerSlot !== playerSlot) {
            return json({ error: 'Not your turn' }, { status: 400 });
        }

        // Validate property exists (check regular properties, spaceports, and utilities)
        const property = getPropertyByAnyType(body.propertyId);
        if (!property) {
            return json({ error: 'Invalid property ID' }, { status: 400 });
        }

        // Get property owner
        const owner = gameState.getPropertyOwner(body.propertyId);
        if (owner === undefined) {
            return json({
                error: 'Property is not owned. It may have been sold or the game state may be out of sync.'
            }, { status: 400 });
        }

        if (owner === playerSlot) {
            return json({ error: 'Cannot pay rent to yourself' }, { status: 400 });
        }

        // Calculate rent
        const rent = RentCalculator.calculateRent(
            gameState,
            body.propertyId,
            owner,
            body.diceRoll
        );

        // Pay rent (allow negative credits)
        gameState.forceSubtractCredits(playerSlot, rent);
        gameState.addCredits(owner, rent);

        // Set timer if credits are now negative, otherwise clear it
        if (gameState.getPlayerCredits(playerSlot) < 0) {
            gameState.setNegativeCreditsTimer(playerSlot, Date.now());
        } else {
            gameState.clearNegativeCreditsTimer(playerSlot);
        }

        // Save game state
        await saveGameState(game, gameState, gameStorage);

        // Build + broadcast player event
        const payer = gameState.getPlayerBySlot(playerSlot);
        const ownerPlayer = gameState.getPlayerBySlot(owner);
        
        if (!payer) {
            return json({ error: 'Payer not found' }, { status: 400 });
        }
        if (!ownerPlayer) {
            return json({ error: 'Property owner not found' }, { status: 400 });
        }
        
        const propertyName = getPropertyName(body.propertyId);
        const playerEvent = createPlayerEvent(
            playerSlot,
            payer.name,
            payer.token,
            'pay-rent',
            `${formatPlayerNameForLog(payer.name, playerSlot)} pays ${formatPlayerNameForLog(ownerPlayer.name, owner)} ` +
                `${formatCredits(rent)} credits in rent for ${formatPropertyNameForLog(propertyName, body.propertyId)}`
        );

        await notifyGameUpdate(
            gameId!,
            game.gameState,
            'pay-rent',
            [playerEvent]
        );

        return json({
            success: true,
            rent,
            gameState: game.gameState,
            playerEvent
        });
    } catch (error) {
        return handleApiError(error, 'paying rent');
    }
};
