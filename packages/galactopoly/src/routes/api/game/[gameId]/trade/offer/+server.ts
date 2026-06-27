/**
 * Trade offer endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { validateAndLoadGame, handleApiError } from '$lib/server/api-utils';
import { executeGameAction } from '$lib/server/executeGameAction';
import { AiDecisionMaker } from '$lib/server/ai/AiDecisionMaker';
import { logger } from 'multiplayer-framework/shared';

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

        const validation = await validateAndLoadGame(gameId, platform, true, parseInt(body.playerId));
        if ('error' in validation) {
            return validation.error;
        }
        let { gameStorage, game, gameState, playerSlot } = validation;

        if (gameState.currentPlayerSlot !== playerSlot) {
            return json({ error: 'You can only create trades during your turn' }, { status: 400 });
        }

        const recipient = gameState.getPlayerBySlot(body.recipientSlot);
        if (!recipient) {
            return json({ error: 'Player not found' }, { status: 400 });
        }

        const { result, gameState: stateData } = await executeGameAction({
            gameId: gameId!,
            game,
            gameState,
            gameStorage,
            platform,
            action: {
                type: 'tradeOffer',
                playerSlot,
                recipientSlot: body.recipientSlot,
                initiatorProperties: body.initiatorProperties || [],
                recipientProperties: body.recipientProperties || [],
                initiatorMoney: body.initiatorMoney || 0,
                recipientMoney: body.recipientMoney || 0
            }
        });

        const tradeOffer = result.extra?.tradeOffer;
        if (!tradeOffer) {
            return json({ error: 'Failed to create trade offer' }, { status: 400 });
        }

        if (recipient.isAI) {
            const reloaded = await validateAndLoadGame(gameId, platform, false);
            if ('error' in reloaded) {
                return reloaded.error;
            }
            ({ gameStorage, game, gameState } = reloaded);

            const shouldAccept = AiDecisionMaker.shouldAcceptTrade(gameState, body.recipientSlot, tradeOffer);
            if (shouldAccept) {
                const acceptResult = await executeGameAction({
                    gameId: gameId!,
                    game,
                    gameState,
                    gameStorage,
                    platform,
                    action: { type: 'tradeAccept', playerSlot: body.recipientSlot, tradeId: tradeOffer.id }
                });
                return json({
                    success: true,
                    gameState: acceptResult.gameState,
                    tradeOffer,
                    aiResponse: 'accepted' as const
                });
            }

            const rejectionReason = AiDecisionMaker.getTradeRejectionReason(
                gameState,
                body.recipientSlot,
                tradeOffer
            );
            logger.info(`[AI Trade Rejection] ${rejectionReason}`);

            const rejectResult = await executeGameAction({
                gameId: gameId!,
                game,
                gameState,
                gameStorage,
                platform,
                action: { type: 'tradeReject', playerSlot: body.recipientSlot, tradeId: tradeOffer.id }
            });

            return json({
                success: true,
                gameState: rejectResult.gameState,
                tradeOffer,
                aiResponse: 'rejected' as const
            });
        }

        return json({
            success: true,
            gameState: stateData,
            tradeOffer
        });
    } catch (error) {
        return handleApiError(error, 'creating trade offer');
    }
};
