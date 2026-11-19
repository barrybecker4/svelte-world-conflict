/**
 * Execute card action endpoint (for move, money, and jail actions that were deferred)
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import type { Card } from '#lib/game/entities/gameTypes.js';
import { validateAndLoadGame, handleApiError } from '#lib/server/api-utils.js';
import { executeGameAction } from '#lib/server/executeGameAction.js';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId: string; card: Card };

        const validation = await validateAndLoadGame(gameId, platform, false);
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState } = validation;
        const playerSlot = parseInt(body.playerId);

        if (body.card.action.type !== 'move' && body.card.action.type !== 'jail' && body.card.action.type !== 'money') {
            return json({ error: 'Card action is not a move, money, or jail action' }, { status: 400 });
        }

        const { result, gameState: stateData } = await executeGameAction({
            gameId: gameId!,
            game,
            gameState,
            gameStorage,
            platform,
            action: { type: 'executeCardAction', playerSlot, card: body.card }
        });

        return json({
            success: true,
            result: result.extra?.result,
            landingAction: result.presentation?.landingAction,
            passedHyperwarp: result.presentation?.passedHyperwarp,
            movementReplays: result.presentation?.movementReplays,
            gameState: stateData
        });
    } catch (error) {
        return handleApiError(error, 'executing card action');
    }
};
