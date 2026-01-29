/**
 * Trade offer endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { TradeManager } from '$lib/game/mechanics/TradeManager';
import { getPropertyName } from '$lib/game/mechanics/propertyUtils';
import { validateAndLoadGame, saveGameState, notifyGameUpdate, createPlayerEvent, handleApiError } from '$lib/server/api-utils';
import { formatCredits } from '$lib/utils/formatUtils';
import { formatPlayerNameForLog } from '$lib/utils/logMessageUtils';
import { AiDecisionMaker } from '$lib/server/ai/AiDecisionMaker';
import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import type { TradeOffer } from '$lib/game/entities/gameTypes';
import type { GameStorage } from '$lib/server/storage/GameStorage';
import { logger } from 'multiplayer-framework/shared';

/**
 * Format trade details into a readable message
 */
function formatTradeMessage(
    initiatorName: string,
    initiatorSlot: number,
    recipientName: string,
    recipientSlot: number,
    initiatorProperties: number[],
    recipientProperties: number[],
    initiatorMoney: number,
    recipientMoney: number
): string {
    const initiatorProps = initiatorProperties.map(getPropertyName).join(', ') || 'nothing';
    const recipientProps = recipientProperties.map(getPropertyName).join(', ') || 'nothing';
    const initiatorMoneyStr = initiatorMoney > 0 ? formatCredits(initiatorMoney) : 'nothing';
    const recipientMoneyStr = recipientMoney > 0 ? formatCredits(recipientMoney) : 'nothing';

    return `${formatPlayerNameForLog(initiatorName, initiatorSlot)} offers to trade ${initiatorProps}${initiatorMoney > 0 ? ` and ${initiatorMoneyStr}` : ''} for ${formatPlayerNameForLog(recipientName, recipientSlot)}'s ${recipientProps}${recipientMoney > 0 ? ` and ${recipientMoneyStr}` : ''}`;
}

/**
 * Create and broadcast trade offer event
 */
async function broadcastTradeOffer(
    gameId: string,
    gameState: any,
    initiatorSlot: number,
    initiatorName: string,
    initiatorToken: string,
    recipientSlot: number,
    recipientName: string,
    initiatorProperties: number[],
    recipientProperties: number[],
    initiatorMoney: number,
    recipientMoney: number
): Promise<void> {
    const message = formatTradeMessage(
        initiatorName,
        initiatorSlot,
        recipientName,
        recipientSlot,
        initiatorProperties,
        recipientProperties,
        initiatorMoney,
        recipientMoney
    );
    
    const playerEvent = createPlayerEvent(
        initiatorSlot,
        initiatorName,
        initiatorToken,
        'trade-offer',
        message
    );

    await notifyGameUpdate(
        gameId,
        gameState,
        'trade-offer',
        [playerEvent]
    );
}

/**
 * Handle AI player accepting a trade offer
 */
async function handleAiTradeAccept(
    gameState: GalactopolyGameState,
    gameId: string,
    game: any,
    gameStorage: GameStorage,
    tradeOffer: TradeOffer,
    recipientSlot: number,
    recipientName: string,
    recipientToken: string,
    initiatorName: string
): Promise<{ success: boolean }> {
    const acceptResult = TradeManager.acceptTrade(
        gameState,
        tradeOffer.id,
        recipientSlot
    );

    if (!acceptResult.success) {
        return { success: false };
    }

    await saveGameState(game, gameState, gameStorage);

    const acceptMessage = `${formatPlayerNameForLog(recipientName, recipientSlot)} accepts the trade with ${formatPlayerNameForLog(initiatorName, tradeOffer.initiatorSlot)}`;
    const acceptEvent = createPlayerEvent(
        recipientSlot,
        recipientName,
        recipientToken,
        'trade-accept',
        acceptMessage
    );

    await notifyGameUpdate(
        gameId,
        game.gameState,
        'trade-accept',
        [acceptEvent]
    );

    return { success: true };
}

/**
 * Handle AI player rejecting a trade offer
 */
async function handleAiTradeReject(
    gameState: GalactopolyGameState,
    gameId: string,
    game: any,
    gameStorage: GameStorage,
    tradeOffer: TradeOffer,
    recipientSlot: number,
    recipientName: string,
    recipientToken: string,
    initiatorName: string
): Promise<{ success: boolean }> {
    const rejectionReason = AiDecisionMaker.getTradeRejectionReason(
        gameState,
        recipientSlot,
        tradeOffer
    );
    logger.info(`[AI Trade Rejection] ${rejectionReason}`);

    const rejectResult = TradeManager.rejectTrade(
        gameState,
        tradeOffer.id,
        recipientSlot
    );

    if (!rejectResult.success) {
        return { success: false };
    }

    await saveGameState(game, gameState, gameStorage);

    // Format rejection reason for UI display (remove "AI (difficulty) rejecting trade:" prefix)
    const reasonForUI = rejectionReason.replace(/^AI \([^)]+\) rejecting trade: /, '');
    const rejectMessage = `${formatPlayerNameForLog(recipientName, recipientSlot)} rejects the trade offer from ${formatPlayerNameForLog(initiatorName, tradeOffer.initiatorSlot)}. ${reasonForUI}`;
    const rejectEvent = createPlayerEvent(
        recipientSlot,
        recipientName,
        recipientToken,
        'trade-reject',
        rejectMessage
    );

    await notifyGameUpdate(
        gameId,
        game.gameState,
        'trade-reject',
        [rejectEvent]
    );

    return { success: true };
}

/**
 * Handle AI player's immediate response to a trade offer
 */
async function handleAiTradeResponse(
    gameState: GalactopolyGameState,
    gameId: string,
    game: any,
    gameStorage: GameStorage,
    tradeOffer: TradeOffer,
    recipientSlot: number,
    recipientName: string,
    recipientToken: string,
    initiatorName: string
): Promise<{ success: boolean; aiResponse?: 'accepted' | 'rejected' }> {
    const shouldAccept = AiDecisionMaker.shouldAcceptTrade(
        gameState,
        recipientSlot,
        tradeOffer
    );

    if (shouldAccept) {
        const result = await handleAiTradeAccept(
            gameState,
            gameId,
            game,
            gameStorage,
            tradeOffer,
            recipientSlot,
            recipientName,
            recipientToken,
            initiatorName
        );
        return { ...result, aiResponse: 'accepted' as const };
    } else {
        const result = await handleAiTradeReject(
            gameState,
            gameId,
            game,
            gameStorage,
            tradeOffer,
            recipientSlot,
            recipientName,
            recipientToken,
            initiatorName
        );
        return { ...result, aiResponse: 'rejected' as const };
    }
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

        if (!result.success || !result.tradeOffer) {
            return json({ error: result.error || 'Failed to create trade offer' }, { status: 400 });
        }

        // Get players for validation and events
        const initiator = gameState.getPlayerBySlot(playerSlot);
        const recipient = gameState.getPlayerBySlot(body.recipientSlot);
        
        if (!initiator || !recipient) {
            return json({ error: 'Player not found' }, { status: 400 });
        }

        // Broadcast trade offer event
        await broadcastTradeOffer(
            gameId!,
            game.gameState,
            playerSlot,
            initiator.name,
            initiator.token,
            body.recipientSlot,
            recipient.name,
            body.initiatorProperties || [],
            body.recipientProperties || [],
            body.initiatorMoney || 0,
            body.recipientMoney || 0
        );

        // If recipient is an AI player, immediately process the trade decision
        if (recipient.isAI) {
            const aiResponse = await handleAiTradeResponse(
                gameState,
                gameId!,
                game,
                gameStorage,
                result.tradeOffer,
                body.recipientSlot,
                recipient.name,
                recipient.token,
                initiator.name
            );

            if (aiResponse.success) {
                return json({
                    success: true,
                    gameState: game.gameState,
                    tradeOffer: result.tradeOffer,
                    aiResponse: aiResponse.aiResponse
                });
            }
        }

        // Save game state (for human recipients, trade remains pending)
        await saveGameState(game, gameState, gameStorage);

        return json({
            success: true,
            gameState: game.gameState,
            tradeOffer: result.tradeOffer
        });
    } catch (error) {
        return handleApiError(error, 'creating trade offer');
    }
};

