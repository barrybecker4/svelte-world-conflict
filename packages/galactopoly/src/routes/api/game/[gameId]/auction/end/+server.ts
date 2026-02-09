/**
 * End auction endpoint (called when time expires)
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { validateAndLoadGame, saveGameState, notifyGameUpdate, createPlayerEvent, handleApiError } from '$lib/server/api-utils';
import { AuctionManager } from '$lib/game/mechanics/AuctionManager';
import { logger } from 'multiplayer-framework/shared';
import { formatPlayerNameForLog } from '$lib/utils/logMessageUtils';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;

        // Validate and load game
        const validation = await validateAndLoadGame(gameId, platform, false);
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState } = validation;

        // Idempotent: if auction was already ended by another request (e.g. winner's bid/pass), do not save
        if (!gameState.state.activeAuction) {
            return json({
                success: true,
                gameState: game.gameState
            });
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
        if (endResult.winnerSlot !== undefined) {
            const winner = gameState.getPlayerBySlot(endResult.winnerSlot);
            if (!winner) {
                logger.error(`[auction-end] Winner slot ${endResult.winnerSlot} not found`);
                return json({ error: 'Winner not found' }, { status: 500 });
            }
            
            const winningBid = endResult.winningBid ?? 0;
            const endEvent = createPlayerEvent(
                endResult.winnerSlot,
                winner.name,
                winner.token,
                'auction-end',
                `${formatPlayerNameForLog(winner.name, endResult.winnerSlot)} wins the auction for <strong>${winningBid} credits</strong>`
            );
            
            await notifyGameUpdate(
                gameId!,
                game.gameState,
                'auction-end',
                [endEvent]
            );
        } else {
            await notifyGameUpdate(
                gameId!,
                game.gameState,
                'auction-end',
                undefined
            );
        }

        return json({ 
            success: true, 
            gameState: game.gameState,
            winner: endResult.winnerSlot,
            winningBid: endResult.winningBid
        });
    } catch (error) {
        return handleApiError(error, 'ending auction');
    }
};
