/**
 * Decline property purchase endpoint - starts an auction
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { validateAndLoadGame, handleApiError } from '#lib/server/api-utils.js';
import { executeGameAction } from '#lib/server/executeGameAction.js';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId: string; propertyId: number };

        const validation = await validateAndLoadGame(gameId, platform, true, parseInt(body.playerId));
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState, playerSlot } = validation;

        const { result, gameState: stateData } = await executeGameAction({
            gameId: gameId!,
            game,
            gameState,
            gameStorage,
            platform,
            action: { type: 'declineProperty', playerSlot, propertyId: body.propertyId }
        });

        return json({
            success: true,
            gameState: stateData,
            playerEvent: result.presentation?.playerEvents?.[0],
            auction: result.extra?.auction
        });
    } catch (error) {
        return handleApiError(error, 'declining property');
    }
};
