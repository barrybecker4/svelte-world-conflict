/**
 * Mortgage/unmortgage property endpoint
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
            propertyId: number;
            action: 'mortgage' | 'unmortgage';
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
                type: 'mortgage',
                playerSlot,
                propertyId: body.propertyId,
                action: body.action
            }
        });

        return json({
            success: true,
            amount: result.extra?.amount,
            gameState: stateData
        });
    } catch (error) {
        return handleApiError(error, 'mortgaging property');
    }
};
