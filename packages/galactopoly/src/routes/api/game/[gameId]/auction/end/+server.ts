/**
 * End auction endpoint (called when time expires)
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { validateAndLoadGame, handleApiError } from '#lib/server/api-utils.js';
import { executeGameAction } from '#lib/server/executeGameAction.js';

export const POST: RequestHandler = async ({ params, platform }) => {
    try {
        const { gameId } = params;

        const validation = await validateAndLoadGame(gameId, platform, false);
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState } = validation;

        if (!gameState.state.activeAuction) {
            return json({
                success: true,
                gameState: game.gameState
            });
        }

        const { result, gameState: stateData } = await executeGameAction({
            gameId: gameId!,
            game,
            gameState,
            gameStorage,
            platform,
            action: { type: 'auctionEnd' }
        });

        return json({
            success: true,
            gameState: stateData,
            playerEvent: result.presentation?.playerEvents,
            winner: result.extra?.winner,
            winningBid: result.extra?.winningBid
        });
    } catch (error) {
        return handleApiError(error, 'ending auction');
    }
};
