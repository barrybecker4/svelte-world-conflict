/**
 * Jail action endpoint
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
            action: 'pay' | 'use-card' | 'roll-doubles';
        };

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
            action: { type: 'jailAction', playerSlot, action: body.action }
        });

        return json({
            success: true,
            isDoubles: result.extra?.isDoubles ?? false,
            stillInJail: result.extra?.stillInJail,
            gameState: stateData,
            playerEvent: result.presentation?.playerEvents,
            landingAction: result.presentation?.landingAction,
            passedHyperwarp: result.presentation?.passedHyperwarp,
            movementReplays: result.presentation?.movementReplays
        });
    } catch (error) {
        return handleApiError(error, 'executing jail action');
    }
};
