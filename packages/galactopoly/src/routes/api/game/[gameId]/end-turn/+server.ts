/**
 * End turn endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { TurnManager } from '$lib/game/mechanics/TurnManager';
import { AiTurnProcessor } from '$lib/server/ai/AiTurnProcessor';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { logger } from 'multiplayer-framework/shared';
import type { MovementReplay } from '$lib/game/entities/gameTypes';
import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';

/**
 * Animation duration constants matching the client-side animation timings
 * These must match the values in movementAnimationStore.ts
 */
const ANIMATION_CONSTANTS = {
    DICE_ROLL_DURATION_MS: 1000, // Dice rolling animation duration
    STEP_DURATION_MS: 300, // Per-space movement duration for stepwise movement
    DIAGONAL_DURATION_MS: 1500, // Diagonal movement duration (go to prison: 1300ms + 200ms)
    CLEANUP_DELAY_MS: 500, // Cleanup delay after animation completes
    MINIMUM_TURN_DELAY_MS: 1500, // Minimum delay to ensure smooth transitions
    ANIMATION_BUFFER_MS: 500 // Safety buffer to account for network/rendering delays
} as const;

/**
 * Calculate the expected animation duration for a single movement replay
 * This matches the client-side animation timing in movementAnimationStore.ts
 */
function calculateReplayDuration(replay: MovementReplay): number {
    let duration = 0;

    // Phase 1: Dice rolling animation (if present)
    if (replay.diceRoll) {
        duration += ANIMATION_CONSTANTS.DICE_ROLL_DURATION_MS;
    }

    // Phase 2: Piece movement animation
    if (replay.isDiagonal) {
        duration += ANIMATION_CONSTANTS.DIAGONAL_DURATION_MS;
    } else {
        // Stepwise movement: 300ms per space
        duration += replay.spaces * ANIMATION_CONSTANTS.STEP_DURATION_MS;
    }

    // Phase 3: Cleanup delay after animation
    duration += ANIMATION_CONSTANTS.CLEANUP_DELAY_MS;

    return duration;
}

/**
 * Calculate the expected total animation duration for all movement replays in a turn
 * This is proportional to the actual movement distance and number of rolls
 */
function calculateExpectedAnimationDuration(replays: MovementReplay[]): number {
    if (replays.length === 0) {
        return ANIMATION_CONSTANTS.MINIMUM_TURN_DELAY_MS;
    }

    let totalDuration = 0;
    for (const replay of replays) {
        totalDuration += calculateReplayDuration(replay);
    }

    // Add buffer for network delays and rendering
    totalDuration += ANIMATION_CONSTANTS.ANIMATION_BUFFER_MS;

    // Ensure minimum delay for smooth transitions
    return Math.max(totalDuration, ANIMATION_CONSTANTS.MINIMUM_TURN_DELAY_MS);
}

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId: string };

        if (!gameId) {
            return json({ error: 'Game ID is required' }, { status: 400 });
        }

        const gameStorage = GameStorage.create(platform!);
        const game = await gameStorage.getGame(gameId);

        if (!game || !game.gameState) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        let gameState = GalactopolyGameState.fromJSON(game.gameState);
        const playerSlot = parseInt(body.playerId);

        // Validate turn
        if (gameState.currentPlayerSlot !== playerSlot) {
            return json({ error: 'Not your turn' }, { status: 400 });
        }

        if (!TurnManager.canEndTurn(gameState, playerSlot)) {
            const credits = gameState.getPlayerCredits(playerSlot);
            if (credits < 0) {
                return json({ error: 'Cannot end turn with negative credits. You must recover or go bankrupt.' }, { status: 400 });
            }
            return json({ error: 'Cannot end turn yet' }, { status: 400 });
        }

        // Check for expired timers and auto-bankrupt before ending turn
        const bankruptedSlots = TurnManager.checkAndAutoBankrupt(gameState, GALACTOPOLY_CONSTANTS.NEGATIVE_CREDITS_TIMEOUT_MS);
        
        // If current player was auto-bankrupted, don't proceed with turn end
        if (bankruptedSlots.includes(playerSlot)) {
            // Save state and notify
            game.gameState = gameState.toJSON();
            game.lastUpdateAt = Date.now();
            await gameStorage.saveGame(game);
            
            try {
                await WebSocketNotifications.notifyGameUpdate(gameId, game.gameState);
            } catch (wsError) {
                logger.warn('WebSocket notification failed:', wsError);
            }
            
            return json({ error: 'You were automatically bankrupted due to negative credits timeout' }, { status: 400 });
        }

        // Clear timer if credits are non-negative
        if (gameState.getPlayerCredits(playerSlot) >= 0) {
            gameState.clearNegativeCreditsTimer(playerSlot);
        }

        // Advance turn
        TurnManager.advanceTurn(gameState);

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

        // Process AI turns if next player is AI
        const aiActions: any[] = [];
        let maxAiTurns = 10; // Prevent infinite loops
        let turnCount = 0;

        while (turnCount < maxAiTurns) {
            const currentPlayer = gameState.getCurrentPlayer();
            if (!currentPlayer || !currentPlayer.isAI) {
                break; // Next player is human, stop processing
            }

            // Track timestamp before processing to identify replays created during this turn
            const turnStartTimestamp = Date.now() - 100; // Small buffer to account for any timing differences

            // Process AI turn
            const aiResult = await AiTurnProcessor.processAiTurn(
                gameState,
                currentPlayer.slotIndex,
                gameId,
                gameStorage
            );

            if (aiResult.success) {
                // Use the gameState from the AI turn processor result to ensure we have the latest state
                // The AI turn processor may have updated the state during its execution
                gameState = aiResult.gameState;

                // Collect AI actions for response
                aiActions.push(...aiResult.actions);

                // Broadcast update with AI actions BEFORE advancing turn
                // This ensures the client shows the AI as current player during their turn
                try {
                    await WebSocketNotifications.notifyAiAction(gameId, gameState.toJSON(), aiResult.actions);
                } catch (wsError) {
                    logger.warn('WebSocket notification failed:', wsError);
                }

                // Verify the AI turn is complete before advancing
                if (!gameState.state.hasRolled) {
                    logger.warn(`AI turn completed but hasRolled is false for player ${currentPlayer.slotIndex}, setting it now`);
                    gameState.state.hasRolled = true;
                }

                // Calculate expected animation duration based on movement replays created during this turn
                // Filter replays by current player and timestamp to only count replays from this turn
                const allReplays = gameState.state.recentMovementReplays || [];
                const currentPlayerReplays = allReplays.filter(
                    replay => 
                        replay.playerSlotIndex === currentPlayer.slotIndex &&
                        replay.timestamp >= turnStartTimestamp
                );
                
                // Calculate precise animation duration proportional to movement distance
                const animationDelay = calculateExpectedAnimationDuration(currentPlayerReplays);

                logger.debug(`[end-turn] AI player ${currentPlayer.slotIndex} has ${currentPlayerReplays.length} movement replays, calculated animation delay: ${animationDelay}ms`);

                // Advance turn after AI completes (and after notifying)
                TurnManager.advanceTurn(gameState);

                // Save updated state
                const updatedGame = await gameStorage.getGame(gameId);
                if (updatedGame) {
                    updatedGame.gameState = gameState.toJSON();
                    updatedGame.lastUpdateAt = Date.now();
                    await gameStorage.saveGame(updatedGame);
                }

                turnCount++;

                // Check if next player is AI before adding delay
                const nextPlayer = gameState.getCurrentPlayer();
                if (nextPlayer?.isAI && turnCount < maxAiTurns) {
                    // Wait for animations to complete before processing next AI player
                    // This ensures the previous AI's animations (including doubles rolls) finish first
                    await new Promise(resolve => setTimeout(resolve, animationDelay));
                }
            } else {
                logger.error(`AI turn failed: ${aiResult.error}`);
                break;
            }
        }

        // Use the in-memory gameState which includes all movement replays from AI turns
        // Don't retrieve from storage as it might be stale or missing replays
        const finalGameState = gameState.toJSON();

        // Always send a final update with the current state
        // This ensures the next player (human or AI) is notified it's their turn
        // This is especially important when transitioning from AI to human player
        try {
            await WebSocketNotifications.notifyGameUpdate(gameId, finalGameState);
        } catch (wsError) {
            logger.warn('WebSocket notification failed:', wsError);
        }

        return json({
            success: true,
            gameState: finalGameState,
            aiActions: aiActions.length > 0 ? aiActions : undefined
        });
    } catch (error) {
        logger.error('Error ending turn:', error);
        return json(
            { error: error instanceof Error ? error.message : 'Failed to end turn' },
            { status: 500 }
        );
    }
};

