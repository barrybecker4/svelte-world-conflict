/**
 * Decline property purchase endpoint (broadcast-only event)
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { validateAndLoadGame, notifyGameUpdate, createPlayerEvent, handleApiError } from '$lib/server/api-utils';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId: string; propertyId: number };

        // Validate and load game
        const validation = await validateAndLoadGame(gameId, platform, true, parseInt(body.playerId));
        if ('error' in validation) {
            return validation.error;
        }
        const { game, gameState, playerSlot } = validation;

        const player = gameState.getPlayerBySlot(playerSlot);
        const propertyName = gameState.state.properties.find(p => p.id === body.propertyId)?.name || 'property';

        const playerEvent = player
            ? createPlayerEvent(
                playerSlot,
                player.name,
                player.token,
                'decline-property',
                `<strong>${player.name}</strong> declines to buy <strong>${propertyName}</strong>`
            )
            : undefined;

        await notifyGameUpdate(
            gameId!,
            game.gameState,
            'decline-property',
            playerEvent ? [playerEvent] : undefined
        );

        return json({ success: true, gameState: game.gameState, playerEvent });
    } catch (error) {
        return handleApiError(error, 'declining property');
    }
};
