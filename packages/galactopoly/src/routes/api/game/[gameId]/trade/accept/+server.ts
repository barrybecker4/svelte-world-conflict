/**
 * Accept trade endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { TradeManager } from '$lib/game/mechanics/TradeManager';
import { getPropertyById } from '$lib/game/constants/properties';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '$lib/game/constants/boardLayout';
import { validateAndLoadGame, saveGameState, notifyGameUpdate, createPlayerEvent, handleApiError } from '$lib/server/api-utils';
import { formatCredits } from '$lib/utils/formatUtils';

/**
 * Get property name by ID (handles all property types: regular, spaceport, utility)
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

        // Accept trade
        const result = TradeManager.acceptTrade(gameState, body.tradeId, playerSlot);
        if (!result.success) {
            return json({ error: result.error }, { status: 400 });
        }

        // Find the trade to get details for event (it's been removed, so we need to check pendingTrades first)
        // Actually, we can't get it after removal, so we'll need to pass trade details or reconstruct
        // For now, let's get it before accepting
        const trade = gameState.getPendingTrades().find(t => t.id === body.tradeId);
        
        // Save game state
        await saveGameState(game, gameState, gameStorage);

        // Get players for event
        if (trade) {
            const initiator = gameState.getPlayerBySlot(trade.initiatorSlot);
            const recipient = gameState.getPlayerBySlot(trade.recipientSlot);
            
            if (initiator && recipient) {
                const initiatorProps = trade.initiatorProperties.map(getPropertyName).join(', ') || 'nothing';
                const recipientProps = trade.recipientProperties.map(getPropertyName).join(', ') || 'nothing';
                const initiatorMoneyStr = trade.initiatorMoney > 0 ? formatCredits(trade.initiatorMoney) : '';
                const recipientMoneyStr = trade.recipientMoney > 0 ? formatCredits(trade.recipientMoney) : '';
                
                const acceptingPlayer = playerSlot === trade.initiatorSlot ? initiator : recipient;
                const otherPlayer = playerSlot === trade.initiatorSlot ? recipient : initiator;
                
                const message = `<strong>${acceptingPlayer.name}</strong> accepts the trade with <strong>${otherPlayer.name}</strong>`;
                
                const playerEvent = createPlayerEvent(
                    playerSlot,
                    acceptingPlayer.name,
                    acceptingPlayer.token,
                    'trade-accept',
                    message
                );

                // Broadcast via WebSocket
                await notifyGameUpdate(
                    gameId!,
                    game.gameState,
                    'trade-accept',
                    [playerEvent]
                );
            }
        }

        return json({
            success: true,
            gameState: game.gameState
        });
    } catch (error) {
        return handleApiError(error, 'accepting trade');
    }
};

