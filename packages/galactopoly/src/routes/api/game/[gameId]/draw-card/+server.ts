/**
 * Draw card endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { validateAndLoadGame, handleApiError } from '#lib/server/api-utils.js';
import { executeGameAction } from '#lib/server/executeGameAction.js';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId: string; cardType: 'random-events' | 'social-admin' };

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
            action: { type: 'drawCard', playerSlot, cardType: body.cardType }
        });

        return json({
            success: true,
            card: result.extra?.card,
            result: result.extra?.result,
            gameState: stateData,
            playerEvent: result.presentation?.playerEvents?.[0]
        });
    } catch (error) {
        return handleApiError(error, 'drawing card');
    }
};
