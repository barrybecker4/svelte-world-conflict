/**
 * Decline property purchase endpoint - starts an auction
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { validateAndLoadGame, saveGameState, notifyGameUpdate, createPlayerEvent, handleApiError } from '$lib/server/api-utils';
import { AuctionManager } from '$lib/game/mechanics/AuctionManager';
import { getPropertyById } from '$lib/game/constants/properties';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '$lib/game/constants/boardLayout';

/**
 * Get property name by ID (handles all property types)
 */
function getPropertyName(propertyId: number): string {
    const property = getPropertyById(propertyId);
    if (property) {
        return property.name;
    }

    const spaceport = SPACEPORT_PROPERTIES.find(sp => sp.id === propertyId);
    if (spaceport) {
        return spaceport.name;
    }

    const utility = UTILITY_PROPERTIES.find(u => u.id === propertyId);
    if (utility) {
        return utility.name;
    }

    return 'property';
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

        const player = gameState.getPlayerBySlot(playerSlot);
        const propertyName = getPropertyName(body.propertyId);

        // Create decline event
        const declineEvent = player
            ? createPlayerEvent(
                playerSlot,
                player.name,
                player.token,
                'decline-property',
                `<strong>${player.name}</strong> declines to buy <strong>${propertyName}</strong>`
            )
            : undefined;

        // Start auction
        const auctionResult = AuctionManager.startAuction(gameState, body.propertyId, playerSlot);
        if (!auctionResult.success || !auctionResult.auction) {
            return json({ error: auctionResult.error || 'Failed to start auction' }, { status: 400 });
        }

        // Save game state
        await saveGameState(game, gameState, gameStorage);

        // Create auction start event
        const auctionStartEvent = createPlayerEvent(
            playerSlot,
            player?.name || 'System',
            player?.token || 'rocket',
            'auction-start',
            `Auction started for <strong>${propertyName}</strong>! Starting bid: 1 credit`
        );

        // Broadcast events
        await notifyGameUpdate(
            gameId!,
            game.gameState,
            'auction-start',
            [declineEvent, auctionStartEvent].filter(Boolean) as any[]
        );

        return json({ 
            success: true, 
            gameState: game.gameState, 
            playerEvent: declineEvent,
            auction: auctionResult.auction
        });
    } catch (error) {
        return handleApiError(error, 'declining property');
    }
};
