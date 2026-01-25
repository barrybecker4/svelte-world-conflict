/**
 * Place bid in auction endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { validateAndLoadGame, saveGameState, notifyGameUpdate, createPlayerEvent, handleApiError } from '$lib/server/api-utils';
import { AuctionManager } from '$lib/game/mechanics/AuctionManager';
import { AiAuctionStrategy } from '$lib/server/ai/AiAuctionStrategy';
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
        const body = (await request.json()) as { playerId: string; amount: number };

        // Validate and load game
        const validation = await validateAndLoadGame(gameId, platform, false);
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState: initialGameState } = validation;
        let gameState = initialGameState;
        const playerSlot = parseInt(body.playerId);

        // Check if there's an active auction
        if (!gameState.state.activeAuction) {
            return json({ error: 'No active auction' }, { status: 400 });
        }

        // Place bid
        const bidResult = AuctionManager.placeBid(gameState, playerSlot, body.amount);
        if (!bidResult.success) {
            return json({ error: bidResult.error || 'Failed to place bid' }, { status: 400 });
        }

        // Save game state
        await saveGameState(game, gameState, gameStorage);

        // Get player and auction details
        const player = gameState.getPlayerBySlot(playerSlot);
        const auction = gameState.state.activeAuction;
        const propertyName = getPropertyName(auction.propertyId);

        // Create bid event
        const bidEvent = player
            ? createPlayerEvent(
                playerSlot,
                player.name,
                player.token,
                'auction-bid',
                `<strong>${player.name}</strong> bids <strong>${body.amount} credits</strong> on <strong>${propertyName}</strong>`
            )
            : undefined;

        // Process AI bids in response to human bid
        const aiResult = AiAuctionStrategy.processAiAuctionBids(gameState);
        gameState = aiResult.gameState;

        // Convert AI events to player events
        const aiEvents = aiResult.events.map(event =>
            createPlayerEvent(
                event.playerSlot,
                event.playerName,
                event.playerToken,
                event.type as any,
                event.message
            )
        );

        // Update game.gameState with latest state
        game.gameState = gameState.toJSON();

        // Check if auction should end (only one player remaining)
        let shouldEndAuction = AuctionManager.checkOnlyOnePlayerRemaining(gameState);
        if (shouldEndAuction) {
            const endResult = AuctionManager.endAuction(gameState);
            if (endResult.success) {
                game.gameState = gameState.toJSON();
                await saveGameState(game, gameState, gameStorage);
                // Will notify below with end event
            }
        } else {
            // Save game state after AI bids
            await saveGameState(game, gameState, gameStorage);
        }

        // Broadcast events
        const allEvents = bidEvent ? [bidEvent, ...aiEvents] : aiEvents;
        await notifyGameUpdate(
            gameId!,
            game.gameState,
            'auction-bid',
            allEvents.length > 0 ? allEvents : undefined
        );

        return json({ 
            success: true, 
            gameState: game.gameState,
            playerEvent: bidEvent,
            auction: gameState.state.activeAuction
        });
    } catch (error) {
        return handleApiError(error, 'placing bid');
    }
};
