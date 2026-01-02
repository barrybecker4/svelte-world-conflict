/**
 * Execute card action endpoint (for move, money, and jail actions that were deferred)
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { CardManager } from '$lib/game/mechanics/CardManager';
import { LandingHandler, type LandingAction } from '$lib/game/mechanics/LandingHandler';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { calculateSpacesBetween } from '$lib/game/constants/movementOrder';
import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';
import { logger } from 'multiplayer-framework/shared';
import type { Card, MovementReplay } from '$lib/game/entities/gameTypes';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId: string; card: Card };

        if (!gameId) {
            return json({ error: 'Game ID is required' }, { status: 400 });
        }

        const gameStorage = GameStorage.create(platform!);
        const game = await gameStorage.getGame(gameId);

        if (!game || !game.gameState) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        const gameState = GalactopolyGameState.fromJSON(game.gameState);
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

        // Handle timer for money actions (CardManager already sets timer if negative, clear if positive)
        if (body.card.action.type === 'money') {
            if (gameState.getPlayerCredits(playerSlot) >= 0) {
                gameState.clearNegativeCreditsTimer(playerSlot);
            }
        }

        // Check if passed Hyperwarp (for move to target space)
        let passedHyperwarp = false;
        if (body.card.action.type === 'move') {
            if (body.card.action.targetSpace !== undefined) {
                const newPos = result.newPosition || body.card.action.targetSpace;
                // If moving forward and new position is less than current, we passed Hyperwarp (wrapped around)
                // Also check if we're moving from a high position to a low position (wrapping around)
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
            newPosition = 0;
            gameState.setPlayerPosition(playerSlot, newPosition); // Set player position to prison
            isDiagonal = true; // Diagonal move to prison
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
            } else if (body.card.action.type === 'move' && body.card.action.targetSpace !== undefined) {
                // For absolute moves (targetSpace), calculate spaces using movement order logic
                // Note: action.value is for money (like Hyperwarp passing bonus), not for spaces
                spaces = calculateSpacesBetween(currentPos, newPosition);
                if (spaces < 0) {
                    logger.error(`[execute-card-action] Invalid position calculation: from=${currentPos}, to=${newPosition}`);
                    return json({ error: 'Invalid position calculation' }, { status: 500 });
                }
            } else if (body.card.action.type === 'move' && body.card.action.value !== undefined) {
                // For relative moves (no targetSpace), use the action value directly
                spaces = body.card.action.value;
            } else {
                // Fallback: calculate spaces using movement order logic
                spaces = calculateSpacesBetween(currentPos, newPosition);
                if (spaces < 0) {
                    logger.error(`[execute-card-action] Invalid position calculation: from=${currentPos}, to=${newPosition}`);
                    return json({ error: 'Invalid position calculation' }, { status: 500 });
                }
            }
            
            const movementReplay: MovementReplay = {
                id: `movement-${gameId}-${Date.now()}-${playerSlot}`,
                playerSlotIndex: playerSlot,
                fromPosition: currentPos,
                toPosition: newPosition,
                spaces,
                isDiagonal,
                timestamp: Date.now()
            };

            // Add to recent movement replays (limit to last 10)
            if (!gameState.state.recentMovementReplays) {
                gameState.state.recentMovementReplays = [];
            }
            gameState.state.recentMovementReplays.push(movementReplay);
            if (gameState.state.recentMovementReplays.length > 10) {
                gameState.state.recentMovementReplays.shift();
            }
        }

        // Save game state
        game.gameState = gameState.toJSON();
        game.lastUpdateAt = Date.now();
        await gameStorage.saveGame(game);

        // Notify via WebSocket
        try {
            await WebSocketNotifications.notifyGameUpdate(gameId, game.gameState);
        } catch (wsError) {
            logger.warn('WebSocket notification failed:', wsError);
        }

        return json({
            success: true,
            result,
            landingAction,
            passedHyperwarp,
            gameState: game.gameState
        });
    } catch (error) {
        logger.error('Error executing card action:', error);
        return json(
            { error: error instanceof Error ? error.message : 'Failed to execute card action' },
            { status: 500 }
        );
    }
};

