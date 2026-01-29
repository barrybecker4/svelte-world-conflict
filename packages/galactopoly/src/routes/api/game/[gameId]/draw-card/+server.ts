/**
 * Draw card endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { CardManager } from '$lib/game/mechanics/CardManager';
import { validateAndLoadGame, saveGameState, notifyGameUpdate, createPlayerEvent, handleApiError } from '$lib/server/api-utils';
import { formatPlayerNameForLog } from '$lib/utils/logMessageUtils';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId: string; cardType: 'random-events' | 'social-admin' };

        // Validate and load game
        const validation = await validateAndLoadGame(gameId, platform, false);
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState } = validation;
        const playerSlot = parseInt(body.playerId);

        // Draw card
        const card = CardManager.drawCard(gameState, body.cardType);

        // Execute card action (except move, money, and jail actions, which are executed when user clicks button)
        let result = null;
        if (card.action.type !== 'move' && card.action.type !== 'money' && card.action.type !== 'jail') {
            result = CardManager.executeCardAction(gameState, playerSlot, card);
            if (!result.success) {
                return json({ error: result.error }, { status: 400 });
            }
            
            // Handle timer for repairs actions (executed immediately)
            if (card.action.type === 'repairs') {
                if (gameState.getPlayerCredits(playerSlot) < 0) {
                    // Set timer if credits are now negative
                    gameState.setNegativeCreditsTimer(playerSlot, Date.now());
                } else {
                    // Clear timer if credits are non-negative
                    gameState.clearNegativeCreditsTimer(playerSlot);
                }
            }
        }

        // Save game state
        await saveGameState(game, gameState, gameStorage);

        const player = gameState.getPlayerBySlot(playerSlot);
        const playerEvent = player
            ? createPlayerEvent(
                playerSlot,
                player.name,
                player.token,
                'draw-card',
                `${formatPlayerNameForLog(player.name, playerSlot)} draws <strong>${card.title}</strong>: ${card.description}`
            )
            : undefined;

        // Notify via WebSocket (state + event)
        await notifyGameUpdate(
            gameId!,
            game.gameState,
            'draw-card',
            playerEvent ? [playerEvent] : undefined
        );

        return json({
            success: true,
            card,
            result,
            gameState: game.gameState,
            playerEvent
        });
    } catch (error) {
        return handleApiError(error, 'drawing card');
    }
};
