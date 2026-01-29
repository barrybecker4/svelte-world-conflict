/**
 * Pass on auction endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { validateAndLoadGame, saveGameState, notifyGameUpdate, createPlayerEvent, handleApiError } from '$lib/server/api-utils';
import { AuctionManager } from '$lib/game/mechanics/AuctionManager';
import { formatPlayerNameForLog } from '$lib/utils/logMessageUtils';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId: string };

        // Validate and load game
        const validation = await validateAndLoadGame(gameId, platform, false);
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState } = validation;
        const playerSlot = parseInt(body.playerId);

        // Check if there's an active auction
        if (!gameState.state.activeAuction) {
            return json({ error: 'No active auction' }, { status: 400 });
        }

        // Pass on auction
        const passResult = AuctionManager.passOnAuction(gameState, playerSlot);
        if (!passResult.success) {
            return json({ error: passResult.error || 'Failed to pass on auction' }, { status: 400 });
        }

        // Check if only one player remains - if so, end the auction
        let shouldEndAuction = AuctionManager.checkOnlyOnePlayerRemaining(gameState);
        if (!shouldEndAuction) {
            // Also check if time expired
            shouldEndAuction = AuctionManager.checkAuctionExpired(gameState);
        }

        if (shouldEndAuction) {
            // End the auction
            const endResult = AuctionManager.endAuction(gameState);
            if (!endResult.success) {
                return json({ error: endResult.error || 'Failed to end auction' }, { status: 400 });
            }

            // Save game state
            await saveGameState(game, gameState, gameStorage);

            // Get player details
            const player = gameState.getPlayerBySlot(playerSlot);
            const winner = endResult.winnerSlot !== undefined ? gameState.getPlayerBySlot(endResult.winnerSlot) : null;
            const auction = gameState.state.activeAuction; // This will be undefined after endAuction, so get it before

            // Create events
            const passEvent = player
                ? createPlayerEvent(
                    playerSlot,
                    player.name,
                    player.token,
                    'auction-pass',
                    `${formatPlayerNameForLog(player.name, playerSlot)} passes on the auction`
                )
                : undefined;

            const endEvent = winner
                ? createPlayerEvent(
                    endResult.winnerSlot!,
                    winner.name,
                    winner.token,
                    'auction-end',
                    `${formatPlayerNameForLog(winner.name, endResult.winnerSlot!)} wins the auction for <strong>${endResult.winningBid || 0} credits</strong>`
                )
                : undefined;

            // Broadcast events
            await notifyGameUpdate(
                gameId!,
                game.gameState,
                'auction-end',
                [passEvent, endEvent].filter(Boolean) as any[]
            );

            return json({ 
                success: true, 
                gameState: game.gameState,
                playerEvent: passEvent,
                auctionEnded: true,
                winner: endResult.winnerSlot,
                winningBid: endResult.winningBid
            });
        }

        // Save game state
        await saveGameState(game, gameState, gameStorage);

        // Get player details
        const player = gameState.getPlayerBySlot(playerSlot);

        // Create pass event
        const passEvent = player
            ? createPlayerEvent(
                playerSlot,
                player.name,
                player.token,
                'auction-pass',
                `${formatPlayerNameForLog(player.name, playerSlot)} passes on the auction`
            )
            : undefined;

        // Broadcast events
        await notifyGameUpdate(
            gameId!,
            game.gameState,
            'auction-pass',
            passEvent ? [passEvent] : undefined
        );

        return json({ 
            success: true, 
            gameState: game.gameState,
            playerEvent: passEvent
        });
    } catch (error) {
        return handleApiError(error, 'passing on auction');
    }
};
