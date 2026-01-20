/**
 * End auction endpoint (called when time expires)
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { validateAndLoadGame, saveGameState, notifyGameUpdate, createPlayerEvent, handleApiError } from '$lib/server/api-utils';
import { AuctionManager } from '$lib/game/mechanics/AuctionManager';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;

        // Validate and load game
        const validation = await validateAndLoadGame(gameId, platform, false);
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState } = validation;

        // Check if there's an active auction
        if (!gameState.state.activeAuction) {
            return json({ error: 'No active auction' }, { status: 400 });
        }

        // Check if auction should end
        if (!AuctionManager.checkAuctionExpired(gameState)) {
            return json({ error: 'Auction has not expired yet' }, { status: 400 });
        }

        // End the auction
        const endResult = AuctionManager.endAuction(gameState);
        if (!endResult.success) {
            return json({ error: endResult.error || 'Failed to end auction' }, { status: 400 });
        }

        // Save game state
        await saveGameState(game, gameState, gameStorage);

        // Get winner details
        const winner = endResult.winnerSlot !== undefined ? gameState.getPlayerBySlot(endResult.winnerSlot) : null;

        // Create end event
        const endEvent = winner
            ? createPlayerEvent(
                endResult.winnerSlot!,
                winner.name,
                winner.token,
                'auction-end',
                `<strong>${winner.name}</strong> wins the auction for <strong>${endResult.winningBid || 0} credits</strong>`
            )
            : undefined;

        // Broadcast events
        await notifyGameUpdate(
            gameId!,
            game.gameState,
            'auction-end',
            endEvent ? [endEvent] : undefined
        );

        return json({ 
            success: true, 
            gameState: game.gameState,
            playerEvent: endEvent,
            winner: endResult.winnerSlot,
            winningBid: endResult.winningBid
        });
    } catch (error) {
        return handleApiError(error, 'ending auction');
    }
};
