/**
 * Place bid in auction endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { validateAndLoadGame, handleApiError } from '#lib/server/api-utils.js';
import { executeGameAction } from '#lib/server/executeGameAction.js';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId: string; amount: number };

        const validation = await validateAndLoadGame(gameId, platform, false);
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState } = validation;
        const playerSlot = parseInt(body.playerId);

        if (!gameState.state.activeAuction) {
            return json({ error: 'No active auction' }, { status: 400 });
        }

        const { result, gameState: stateData } = await executeGameAction({
            gameId: gameId!,
            game,
            gameState,
            gameStorage,
            platform,
            action: { type: 'auctionBid', playerSlot, amount: body.amount }
        });

        return json({
            success: true,
            gameState: stateData,
            playerEvent: result.presentation?.playerEvents,
            auction: result.extra?.auction,
            auctionEnded: result.extra?.auctionEnded,
            winner: result.extra?.winner,
            winningBid: result.extra?.winningBid
        });
    } catch (error) {
        return handleApiError(error, 'placing bid');
    }
};
