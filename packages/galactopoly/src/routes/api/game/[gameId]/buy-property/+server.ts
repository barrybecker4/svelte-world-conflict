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
import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import type { Player } from '$lib/game/entities/gameTypes';

/**
 * Get property name by ID (handles all property types: regular, spaceport, utility)
 */
function getPropertyName(propertyId: number): string {
    // Try regular properties first
    const property = getPropertyById(propertyId);
    if (property) {
        return property.name;
    }

    // Check spaceports
    const spaceport = SPACEPORT_PROPERTIES.find(sp => sp.id === propertyId);
    if (spaceport) {
        return spaceport.name;
    }

    // Check utilities
    const utility = UTILITY_PROPERTIES.find(u => u.id === propertyId);
    if (utility) {
        return utility.name;
    }

    return 'property';
}

/**
 * Calculate the adjusted property price with cost multiplier
 */
function calculateAdjustedPrice(
    gameState: GalactopolyGameState,
    propertyId: number
): number {
    const basePrice = PropertyManager.getPropertyPrice(gameState, propertyId);
    const multiplier = gameState.state.settings?.planetsCostMultiple || 1;
    return Math.floor(basePrice * multiplier);
}

/**
 * Create player events for property purchase and set completion
 */
function createPurchaseEvents(
    player: Player,
    playerSlot: number,
    propertyName: string,
    price: number,
    setCompletion: { completed: boolean; setName?: string }
): Array<ReturnType<typeof createPlayerEvent>> {
    const events: Array<ReturnType<typeof createPlayerEvent>> = [];

    // Base message for property purchase
    let message = `<strong>${player.name}</strong> buys <strong>${propertyName}</strong> for ${formatCredits(price)}`;

    // If set is completed, enhance the message
    if (setCompletion.completed && setCompletion.setName) {
        message = `${message} and completes the <strong>${setCompletion.setName}</strong> set!`;
    }

    // Create buy-property event
    const buyEvent = createPlayerEvent(
        playerSlot,
        player.name,
        player.token,
        'buy-property',
        message
    );
    events.push(buyEvent);

    // If set completed, also create complete-set event for fanfare
    if (setCompletion.completed) {
        const completeSetEvent = createPlayerEvent(
            playerSlot,
            player.name,
            player.token,
            'complete-set',
            message
        );
        events.push(completeSetEvent);
    }

    return events;
}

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

        // Get player and property details
        const player = gameState.getPlayerBySlot(playerSlot);
        if (!player) {
            return json({ error: 'Player not found' }, { status: 400 });
        }

        const propertyName = getPropertyName(body.propertyId);
        const price = calculateAdjustedPrice(gameState, body.propertyId);

        // Check if this purchase completes a set
        const setCompletion = PropertyManager.checkSetCompletion(gameState, playerSlot, body.propertyId);

        // Create player events
        const playerEvents = createPurchaseEvents(player, playerSlot, propertyName, price, setCompletion);

        // Broadcast events via WebSocket
        await notifyGameUpdate(
            gameId!,
            game.gameState,
            'buy-property',
            playerEvents.length > 0 ? playerEvents : undefined
        );

        return json({
            success: true,
            gameState: game.gameState,
            playerEvent: playerEvents[0], // Return first event for backward compatibility
            setCompleted: setCompletion.completed
        });
    } catch (error) {
        return handleApiError(error, 'buying property');
    }
};
