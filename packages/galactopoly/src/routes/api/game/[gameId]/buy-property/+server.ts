/**
 * Buy property endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { PropertyManager } from '$lib/game/mechanics/PropertyManager';
import { formatCredits } from '$lib/utils/formatUtils';
import { getPropertyById } from '$lib/game/constants/properties';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '$lib/game/constants/boardLayout';
import { validateAndLoadGame, saveGameState, notifyGameUpdate, createPlayerEvent, handleApiError } from '$lib/server/api-utils';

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

        // Buy property
        const result = PropertyManager.buyProperty(gameState, playerSlot, body.propertyId);

        if (!result.success) {
            return json({ error: result.error }, { status: 400 });
        }

        // Save game state
        await saveGameState(game, gameState, gameStorage);

        // Build + broadcast player event (so other humans see it)
        const player = gameState.getPlayerBySlot(playerSlot);

        // Get property name and base price (handles all property types: regular, spaceport, utility)
        let propertyName = 'property';
        const basePrice = PropertyManager.getPropertyPrice(gameState, body.propertyId);

        if (basePrice > 0) {
            // Try to get property name from regular properties
            const property = getPropertyById(body.propertyId);
            if (property) {
                propertyName = property.name;
            } else {
                // Check spaceports
                const spaceport = SPACEPORT_PROPERTIES.find(sp => sp.id === body.propertyId);
                if (spaceport) {
                    propertyName = spaceport.name;
                } else {
                    // Check utilities
                    const utility = UTILITY_PROPERTIES.find(u => u.id === body.propertyId);
                    if (utility) {
                        propertyName = utility.name;
                    }
                }
            }
        }

        // Calculate adjusted price with multiplier
        const price = Math.floor(basePrice * (gameState.state.settings?.planetsCostMultiple || 1));
        const playerEvent = player
            ? createPlayerEvent(
                playerSlot,
                player.name,
                player.token,
                'buy-property',
                `<strong>${player.name}</strong> buys <strong>${propertyName}</strong> for ${formatCredits(price)}`
            )
            : undefined;

        await notifyGameUpdate(
            gameId!,
            game.gameState,
            'buy-property',
            playerEvent ? [playerEvent] : undefined
        );

        return json({
            success: true,
            gameState: game.gameState,
            playerEvent
        });
    } catch (error) {
        return handleApiError(error, 'buying property');
    }
};
