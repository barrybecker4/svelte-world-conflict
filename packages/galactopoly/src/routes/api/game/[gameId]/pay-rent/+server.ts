/**
 * Pay rent endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getPropertyByAnyType } from '#lib/game/mechanics/propertyUtils.js';
import { validateAndLoadGame, handleApiError } from '#lib/server/api-utils.js';
import { executeGameAction } from '#lib/server/executeGameAction.js';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId: string; propertyId: number; diceRoll?: number };

        const validation = await validateAndLoadGame(gameId, platform, false);
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState } = validation;
        const playerSlot = parseInt(body.playerId);

        if (gameState.currentPlayerSlot !== playerSlot) {
            return json({ error: 'Not your turn' }, { status: 400 });
        }

        const property = getPropertyByAnyType(body.propertyId);
        if (!property) {
            return json({ error: 'Invalid property ID' }, { status: 400 });
        }

        const owner = gameState.getPropertyOwner(body.propertyId);
        if (owner === undefined) {
            return json(
                {
                    error: 'Property is not owned. It may have been sold or the game state may be out of sync.'
                },
                { status: 400 }
            );
        }

        if (owner === playerSlot) {
            return json({ error: 'Cannot pay rent to yourself' }, { status: 400 });
        }

        const { result, gameState: stateData } = await executeGameAction({
            gameId: gameId!,
            game,
            gameState,
            gameStorage,
            platform,
            action: {
                type: 'payRent',
                playerSlot,
                propertyId: body.propertyId,
                diceRoll: body.diceRoll
            }
        });

        return json({
            success: true,
            rent: result.extra?.rent,
            gameState: stateData,
            playerEvent: result.presentation?.playerEvents?.[0]
        });
    } catch (error) {
        return handleApiError(error, 'paying rent');
    }
};
