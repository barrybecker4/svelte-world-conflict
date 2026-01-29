/**
 * Decline property purchase endpoint - starts an auction
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { validateAndLoadGame, saveGameState, notifyGameUpdate, createPlayerEvent, handleApiError } from '$lib/server/api-utils';
import { AuctionManager } from '$lib/game/mechanics/AuctionManager';
import { AiAuctionStrategy } from '$lib/server/ai/AiAuctionStrategy';
import { getPropertyName } from '$lib/game/mechanics/propertyUtils';
import { formatPlayerNameForLog, formatPropertyNameForLog } from '$lib/utils/logMessageUtils';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId: string; propertyId: number };

        // Validate and load game
        const validation = await validateAndLoadGame(gameId, platform, true, parseInt(body.playerId));
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState: initialGameState, playerSlot } = validation;
        let gameState = initialGameState;

        const player = gameState.getPlayerBySlot(playerSlot);
        if (!player) {
            return json({ error: 'Player not found' }, { status: 400 });
        }
        
        const propertyName = getPropertyName(body.propertyId);
        const declineEvent = createPlayerEvent(
            playerSlot,
            player.name,
            player.token,
            'decline-property',
            `${formatPlayerNameForLog(player.name, playerSlot)} declines to buy ${formatPropertyNameForLog(propertyName, body.propertyId)}`
        );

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
            player.name,
            player.token,
            'auction-start',
            `Auction started for ${formatPropertyNameForLog(propertyName, body.propertyId)}! Starting bid: 1 credit`
        );

        // Process AI bids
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
        const allEvents = [declineEvent, auctionStartEvent, ...aiEvents];
        await notifyGameUpdate(
            gameId!,
            game.gameState,
            'auction-start',
            allEvents
        );

        return json({ 
            success: true, 
            gameState: game.gameState, 
            playerEvent: declineEvent,
            auction: gameState.state.activeAuction
        });
    } catch (error) {
        return handleApiError(error, 'declining property');
    }
};
