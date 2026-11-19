/**
 * Negotiate trade endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { validateAndLoadGame, handleApiError } from '#lib/server/api-utils.js';
import { executeGameAction } from '#lib/server/executeGameAction.js';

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

        const validation = await validateAndLoadGame(gameId, platform, false);
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState } = validation;
        const playerSlot = parseInt(body.playerId);

        const { result, gameState: stateData } = await executeGameAction({
            gameId: gameId!,
            game,
            gameState,
            gameStorage,
            platform,
            action: {
                type: 'tradeNegotiate',
                playerSlot,
                tradeId: body.tradeId,
                newInitiatorProperties: body.newInitiatorProperties || [],
                newRecipientProperties: body.newRecipientProperties || [],
                newInitiatorMoney: body.newInitiatorMoney || 0,
                newRecipientMoney: body.newRecipientMoney || 0
            }
        });

        return json({
            success: true,
            gameState: stateData,
            tradeOffer: result.extra?.tradeOffer
        });
    } catch (error) {
        return handleApiError(error, 'negotiating trade');
    }
};
