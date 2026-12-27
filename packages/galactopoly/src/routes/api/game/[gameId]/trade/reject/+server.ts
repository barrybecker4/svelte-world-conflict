/**
 * Reject trade endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { validateAndLoadGame, handleApiError } from '#lib/server/api-utils.js';
import { executeGameAction } from '#lib/server/executeGameAction.js';
import { resolvePendingTradeForPlayer } from '#lib/game/mechanics/resolvePendingTrade.js';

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

        // Prefer exact id; if the client has a desynced local id (issue #558), fall back to
        // the sole pending trade involving this player. Only treat as idempotent success when
        // there is truly nothing left for them to reject.
        const resolved = resolvePendingTradeForPlayer(gameState.getPendingTrades(), body.tradeId, playerSlot);
        if (resolved.kind === 'gone') {
            return json({
                success: true,
                gameState: game.gameState
            });
        }
        if (resolved.kind === 'missing') {
            return json({ error: 'Trade offer not found' }, { status: 404 });
        }

        const { gameState: stateData } = await executeGameAction({
            gameId: gameId!,
            game,
            gameState,
            gameStorage,
            platform,
            action: { type: 'tradeReject', playerSlot, tradeId: resolved.trade.id }
        });

        return json({
            success: true,
            gameState: stateData
        });
    } catch (error) {
        return handleApiError(error, 'rejecting trade');
    }
};
