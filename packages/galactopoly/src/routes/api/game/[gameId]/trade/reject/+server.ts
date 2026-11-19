/**
 * Reject trade endpoint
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
        };

        const validation = await validateAndLoadGame(gameId, platform, false);
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState } = validation;
        const playerSlot = parseInt(body.playerId);

        const trade = gameState.getPendingTrades().find(t => t.id === body.tradeId);
        if (!trade) {
            return json({
                success: true,
                gameState: game.gameState
            });
        }

        const { gameState: stateData } = await executeGameAction({
            gameId: gameId!,
            game,
            gameState,
            gameStorage,
            platform,
            action: { type: 'tradeReject', playerSlot, tradeId: body.tradeId }
        });

        return json({
            success: true,
            gameState: stateData
        });
    } catch (error) {
        return handleApiError(error, 'rejecting trade');
    }
};
