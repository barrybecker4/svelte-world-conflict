/**
 * Execute card action endpoint (for move, money, and jail actions that were deferred)
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { CardManager } from '$lib/game/mechanics/CardManager';
import { LandingHandler, type LandingAction } from '$lib/game/mechanics/LandingHandler';
import { calculateSpacesBetween } from '$lib/game/constants/movementOrder';
import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';
import { logger } from 'multiplayer-framework/shared';
import type { Card } from '$lib/game/entities/gameTypes';
import { validateAndLoadGame, saveGameState, notifyGameUpdate, createPlayerEvent, handleApiError } from '$lib/server/api-utils';
import { formatPlayerNameForLog } from '$lib/utils/logMessageUtils';
import { createMovementReplay, addReplayToState } from '$lib/server/movementReplayUtils';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId: string; card: Card };

        // Validate and load game
        const validation = await validateAndLoadGame(gameId, platform, false);
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState } = validation;
        const playerSlot = parseInt(body.playerId);

        // Only execute move, money, and jail actions
        if (body.card.action.type !== 'move' && body.card.action.type !== 'jail' && body.card.action.type !== 'money') {
            return json({ error: 'Card action is not a move, money, or jail action' }, { status: 400 });
        }

        // Get current position before move (for move actions)
        const currentPos = gameState.getPlayerPosition(playerSlot);

        // Execute card action
        const result = CardManager.executeCardAction(gameState, playerSlot, body.card);

        if (!result.success) {
            return json({ error: result.error }, { status: 400 });
        }

        // Handle timer for money actions
        if (body.card.action.type === 'money') {
            if (gameState.getPlayerCredits(playerSlot) < 0) {
                // Set timer if credits are now negative
                gameState.setNegativeCreditsTimer(playerSlot, Date.now());
            } else {
                // Clear timer if credits are non-negative
                gameState.clearNegativeCreditsTimer(playerSlot);
            }
        }

        // Check if passed Hyperwarp (for move to target space)
        let passedHyperwarp = false;
        if (body.card.action.type === 'move') {
            if (
                (body.card.action.targetSpace !== undefined || body.card.action.moveToNearest !== undefined) &&
                result.newPosition !== undefined
            ) {
                const newPos = result.newPosition;
                // If moving forward and new position is less than current, we passed Hyperwarp (wrapped around)
                if (newPos < currentPos && currentPos > 10) {
                    passedHyperwarp = true;
                }
            } else if (body.card.action.value !== undefined && body.card.action.value > 0) {
                // For relative moves, check if we would pass Hyperwarp
                const newPos = (currentPos + body.card.action.value) % GALACTOPOLY_CONSTANTS.BOARD_SIZE;
                if (currentPos + body.card.action.value >= GALACTOPOLY_CONSTANTS.BOARD_SIZE) {
                    passedHyperwarp = true;
                }
            }
        }

        // Handle landing on the new space (for move and jail actions only)
        let landingAction: LandingAction | null = null;
        let newPosition = currentPos;
        let isDiagonal = false;

        if (body.card.action.type === 'move' && result.newPosition !== undefined) {
            newPosition = result.newPosition;
            landingAction = LandingHandler.handleLanding(gameState, playerSlot, newPosition);
        } else if (body.card.action.type === 'jail') {
            // For jail actions, create a go-to-jail landing action
            // Note: CardManager.executeCardAction already called putPlayerInJail which sets position to 0
            newPosition = 0;
            isDiagonal = true; // Diagonal move to prison (direct jump, no passing Hyperwarp)
            landingAction = {
                type: 'go-to-jail',
                space: gameState.getBoardSpaceAtPosition(0)
            };
            // Turn ends immediately when going to jail via card, regardless of doubles
            gameState.state.hasRolled = true;
            gameState.state.doublesCount = 0; // Reset doubles count so turn can end
        }
        // Money actions don't require landing actions or movement

        // Create movement replay for card actions that move players
        if (body.card.action.type === 'move' || body.card.action.type === 'jail') {
            let spaces: number;
            if (isDiagonal) {
                spaces = 0;
            } else if (
                body.card.action.type === 'move' &&
                (body.card.action.targetSpace !== undefined || body.card.action.moveToNearest !== undefined)
            ) {
                // For absolute moves (targetSpace or moveToNearest), calculate spaces using movement order logic
                // Note: action.value is for money (like Hyperwarp passing bonus), not for spaces
                spaces = calculateSpacesBetween(currentPos, newPosition);
                if (spaces < 0) {
                    logger.error(`[execute-card-action] Invalid position calculation: from=${currentPos}, to=${newPosition}`);
                    return json({ error: 'Invalid position calculation' }, { status: 500 });
                }
            } else if (
                body.card.action.type === 'move' &&
                body.card.action.value !== undefined &&
                body.card.action.moveToNearest === undefined
            ) {
                // For relative moves (including negative/backwards), use the original value
                // to preserve the direction. The animation code handles negative values correctly.
                spaces = body.card.action.value;
            } else {
                // Fallback: calculate spaces using movement order logic
                spaces = calculateSpacesBetween(currentPos, newPosition);
                if (spaces < 0) {
                    logger.error(`[execute-card-action] Invalid position calculation: from=${currentPos}, to=${newPosition}`);
                    return json({ error: 'Invalid position calculation' }, { status: 500 });
                }
            }

            const movementReplay = createMovementReplay(
                gameId!,
                playerSlot,
                currentPos,
                newPosition,
                spaces,
                isDiagonal
            );

            addReplayToState(gameState, [movementReplay]);
        }

        // Save game state
        await saveGameState(game, gameState, gameStorage);

        // Build player events for log panel (e.g. sent to prison by card)
        const playerEvents: ReturnType<typeof createPlayerEvent>[] = [];
        if (body.card.action.type === 'jail') {
            const player = gameState.getPlayerBySlot(playerSlot);
            if (player) {
                playerEvents.push(
                    createPlayerEvent(
                        playerSlot,
                        player.name,
                        player.token,
                        'jail-action',
                        `${formatPlayerNameForLog(player.name, playerSlot)} was sent to Interstellar Prison (Go to Interstellar Prison card)`
                    )
                );
            }
        }

        // Notify via WebSocket
        await notifyGameUpdate(
            gameId!,
            game.gameState,
            landingAction?.type,
            playerEvents.length > 0 ? playerEvents : undefined
        );

        return json({
            success: true,
            result,
            landingAction,
            passedHyperwarp,
            gameState: game.gameState
        });
    } catch (error) {
        return handleApiError(error, 'executing card action');
    }
};
