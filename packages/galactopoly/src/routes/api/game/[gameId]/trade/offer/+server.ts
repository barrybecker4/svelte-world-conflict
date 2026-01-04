/**
 * Trade offer endpoint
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
            recipientSlot: number;
            initiatorProperties: number[];
            recipientProperties: number[];
            initiatorMoney: number;
            recipientMoney: number;
        };

        // Validate and load game
        const validation = await validateAndLoadGame(gameId, platform, true, parseInt(body.playerId));
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState, playerSlot } = validation;

        // Validate it's the player's turn
        if (gameState.currentPlayerSlot !== playerSlot) {
            return json({ error: 'You can only create trades during your turn' }, { status: 400 });
        }

        // Create trade offer
        const result = TradeManager.createTradeOffer(
            gameState,
            playerSlot,
            body.recipientSlot,
            body.initiatorProperties || [],
            body.recipientProperties || [],
            body.initiatorMoney || 0,
            body.recipientMoney || 0
        );

        if (!result.success) {
            return json({ error: result.error }, { status: 400 });
        }

        // Save game state
        await saveGameState(game, gameState, gameStorage);

        // Get players for event
        const initiator = gameState.getPlayerBySlot(playerSlot);
        const recipient = gameState.getPlayerBySlot(body.recipientSlot);
        
        if (!initiator || !recipient) {
            return json({ error: 'Player not found' }, { status: 400 });
        }

        // Create trade offer event
        const initiatorProps = (body.initiatorProperties || []).map(getPropertyName).join(', ') || 'nothing';
        const recipientProps = (body.recipientProperties || []).map(getPropertyName).join(', ') || 'nothing';
        const initiatorMoneyStr = body.initiatorMoney > 0 ? formatCredits(body.initiatorMoney) : 'nothing';
        const recipientMoneyStr = body.recipientMoney > 0 ? formatCredits(body.recipientMoney) : 'nothing';
        
        const message = `<strong>${initiator.name}</strong> offers to trade ${initiatorProps}${body.initiatorMoney > 0 ? ` and ${initiatorMoneyStr}` : ''} for ${recipient.name}'s ${recipientProps}${body.recipientMoney > 0 ? ` and ${recipientMoneyStr}` : ''}`;
        
        const playerEvent = createPlayerEvent(
            playerSlot,
            initiator.name,
            initiator.token,
            'trade-offer',
            message
        );

        // Broadcast via WebSocket
        await notifyGameUpdate(
            gameId!,
            game.gameState,
            'trade-offer',
            [playerEvent]
        );

        return json({
            success: true,
            gameState: game.gameState,
            tradeOffer: result.tradeOffer
        });
    } catch (error) {
        return handleApiError(error, 'creating trade offer');
    }
};

