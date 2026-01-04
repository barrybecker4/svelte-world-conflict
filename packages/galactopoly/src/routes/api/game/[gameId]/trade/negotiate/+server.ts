/**
 * Negotiate trade endpoint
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
            newInitiatorProperties: number[];
            newRecipientProperties: number[];
            newInitiatorMoney: number;
            newRecipientMoney: number;
        };

        // Validate and load game
        const validation = await validateAndLoadGame(gameId, platform, false);
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState } = validation;
        const playerSlot = parseInt(body.playerId);

        // Negotiate trade (creates counter-offer)
        const result = TradeManager.negotiateTrade(
            gameState,
            body.tradeId,
            playerSlot,
            body.newInitiatorProperties || [],
            body.newRecipientProperties || [],
            body.newInitiatorMoney || 0,
            body.newRecipientMoney || 0
        );

        if (!result.success) {
            return json({ error: result.error }, { status: 400 });
        }

        // Save game state
        await saveGameState(game, gameState, gameStorage);

        // Get players for event
        if (result.tradeOffer) {
            const initiator = gameState.getPlayerBySlot(result.tradeOffer.initiatorSlot);
            const recipient = gameState.getPlayerBySlot(result.tradeOffer.recipientSlot);
            
            if (initiator && recipient) {
                const initiatorProps = result.tradeOffer.initiatorProperties.map(getPropertyName).join(', ') || 'nothing';
                const recipientProps = result.tradeOffer.recipientProperties.map(getPropertyName).join(', ') || 'nothing';
                const initiatorMoneyStr = result.tradeOffer.initiatorMoney > 0 ? formatCredits(result.tradeOffer.initiatorMoney) : '';
                const recipientMoneyStr = result.tradeOffer.recipientMoney > 0 ? formatCredits(result.tradeOffer.recipientMoney) : '';
                
                const message = `<strong>${initiator.name}</strong> negotiates: ${initiatorProps}${result.tradeOffer.initiatorMoney > 0 ? ` and ${initiatorMoneyStr}` : ''} for ${recipient.name}'s ${recipientProps}${result.tradeOffer.recipientMoney > 0 ? ` and ${recipientMoneyStr}` : ''}`;
                
                const playerEvent = createPlayerEvent(
                    playerSlot,
                    initiator.name,
                    initiator.token,
                    'trade-negotiate',
                    message
                );

                // Broadcast via WebSocket
                await notifyGameUpdate(
                    gameId!,
                    game.gameState,
                    'trade-negotiate',
                    [playerEvent]
                );
            }
        }

        return json({
            success: true,
            gameState: game.gameState,
            tradeOffer: result.tradeOffer
        });
    } catch (error) {
        return handleApiError(error, 'negotiating trade');
    }
};

