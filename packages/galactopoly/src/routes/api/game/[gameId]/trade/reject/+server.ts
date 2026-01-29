/**
 * Reject trade endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { TradeManager } from '$lib/game/mechanics/TradeManager';
import { validateAndLoadGame, saveGameState, notifyGameUpdate, createPlayerEvent, handleApiError } from '$lib/server/api-utils';
import { formatPlayerNameForLog } from '$lib/utils/logMessageUtils';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as {
            playerId: string;
            tradeId: string;
        };

        // Validate and load game
        const validation = await validateAndLoadGame(gameId, platform, false);
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState } = validation;
        const playerSlot = parseInt(body.playerId);

        // Get trade before rejecting to create event
        const trade = gameState.getPendingTrades().find(t => t.id === body.tradeId);
        
        // Reject trade
        const result = TradeManager.rejectTrade(gameState, body.tradeId, playerSlot);
        if (!result.success) {
            return json({ error: result.error }, { status: 400 });
        }

        // Save game state
        await saveGameState(game, gameState, gameStorage);

        // Create event if trade existed
        if (trade) {
            const rejectingPlayer = gameState.getPlayerBySlot(playerSlot);
            const otherPlayerSlot = trade.initiatorSlot === playerSlot ? trade.recipientSlot : trade.initiatorSlot;
            const otherPlayer = gameState.getPlayerBySlot(otherPlayerSlot);
            
            if (rejectingPlayer && otherPlayer) {
                const message = `${formatPlayerNameForLog(rejectingPlayer.name, playerSlot)} rejects the trade offer from ${formatPlayerNameForLog(otherPlayer.name, otherPlayerSlot)}`;
                
                const playerEvent = createPlayerEvent(
                    playerSlot,
                    rejectingPlayer.name,
                    rejectingPlayer.token,
                    'trade-reject',
                    message
                );

                // Broadcast via WebSocket
                await notifyGameUpdate(
                    gameId!,
                    game.gameState,
                    'trade-reject',
                    [playerEvent]
                );
            }
        }

        return json({
            success: true,
            gameState: game.gameState
        });
    } catch (error) {
        return handleApiError(error, 'rejecting trade');
    }
};

