/**
 * Animation playback logic for movement animations
 * Handles the actual animation of pieces moving across the board
 */

import { get } from 'svelte/store';
import { physicalToLogical, logicalToPhysical } from '#lib/game/constants/movementOrder.js';
import { GALACTOPOLY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
import { movementAnimations, updateMovementAnimation } from '../movementAnimationStore';
import { logger } from 'multiplayer-framework/shared';

/**
 * Helper delay function
 */
function delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Check if animation was cancelled
 */
function isAnimationCancelled(replayId: string): boolean {
    return !get(movementAnimations).has(replayId);
}

/**
 * Mark animation as done
 */
function markAnimationDone(replayId: string, targetPosition: number): void {
    updateMovementAnimation(replayId, state => {
        state.phase = 'done';
        state.currentPosition = targetPosition;
    });
}

/**
 * Play dice rolling animation phase
 */
async function playDiceRollPhase(replayId: string, hasDiceRoll: boolean): Promise<boolean> {
    if (!hasDiceRoll) {
        return true; // Continue to next phase
    }

    updateMovementAnimation(replayId, state => {
        state.phase = 'dice-rolling';
    });

    // Play for any player's roll (local, remote, or AI) when the replay includes dice
    audioSystem.playSound(SOUNDS.DICE_ROLL).catch(err => {
        logger.warn('Failed to play dice roll sound:', err);
    });

    // Wait for dice animation to complete (1 second)
    await delay(1000);

    // Check if animation was cancelled during dice roll
    if (isAnimationCancelled(replayId)) {
        logger.debug(`[MovementAnimation] Animation ${replayId} was cancelled during dice roll`);
        return false; // Stop animation
    }

    return true; // Continue to next phase
}

/**
 * Play piece movement animation phase
 */
async function playMovementPhase(replayId: string, isDiagonal: boolean): Promise<boolean> {
    updateMovementAnimation(replayId, state => {
        state.phase = 'moving';
    });

    // Animate piece step-by-step through each space
    if (isDiagonal) {
        // Diagonal movement (go to prison) - animate directly
        await animateDiagonalMovement(replayId);
    } else {
        // Normal movement - animate through each space
        await animateStepwiseMovement(replayId);
    }

    // Check if animation was cancelled during movement
    if (isAnimationCancelled(replayId)) {
        logger.debug(`[MovementAnimation] Animation ${replayId} was cancelled during movement`);
        return false; // Stop animation
    }

    return true; // Animation completed successfully
}

/**
 * Play the movement animation sequence
 */
export async function playMovementAnimation(replayId: string): Promise<void> {
    const getState = () => get(movementAnimations).get(replayId);
    const state = getState();
    if (!state) {
        logger.warn(`[MovementAnimation] No state found for replay ${replayId} at start of animation`);
        return;
    }

    const { replay } = state;

    logger.debug(
        `[MovementAnimation] Starting animation for player ${replay.playerSlotIndex}, isDiagonal: ${replay.isDiagonal}, from ${replay.fromPosition} to ${replay.toPosition}`
    );

    try {
        // Phase 1: Dice rolling animation
        const shouldContinue = await playDiceRollPhase(replayId, !!replay.diceRoll);
        if (!shouldContinue) {
            return;
        }

        // Phase 2: Piece movement animation
        const movementCompleted = await playMovementPhase(replayId, replay.isDiagonal);
        if (!movementCompleted) {
            return;
        }

        // Mark as done
        markAnimationDone(replayId, state.targetPosition);
    } catch (err) {
        // Never leave an animation stuck "active" (it pins turn UI).
        logger.error('[MovementAnimation] Unhandled error during animation playback:', err);
        markAnimationDone(replayId, state.targetPosition);
    } finally {
        // Keep animation visible for a bit before cleanup
        // Note: Actual removal is handled by the caller (queueManager) to avoid circular dependencies
        await delay(500);
    }
}

/**
 * Validate spaces value for stepwise movement
 */
function validateSpaces(spaces: number, replay: any): void {
    // Allow negative spaces for backwards movement, but ensure absolute value is within bounds
    const absSpaces = Math.abs(spaces);
    if (absSpaces === 0 || absSpaces > GALACTOPOLY_CONSTANTS.BOARD_SIZE) {
        throw new Error(
            `[MovementAnimation] Invalid spaces value: ${spaces} (expected -${GALACTOPOLY_CONSTANTS.BOARD_SIZE} to -1 or 1-${GALACTOPOLY_CONSTANTS.BOARD_SIZE}). Replay: ${JSON.stringify(replay)}`
        );
    }
}

/**
 * Animate a single step in stepwise movement
 */
async function animateStep(
    replayId: string,
    stepNumber: number,
    totalSteps: number,
    physicalPosition: number,
    logicalPosition: number
): Promise<boolean> {
    logger.debug(
        `[MovementAnimation] Step ${stepNumber}/${totalSteps}: moving to position ${physicalPosition} (logical: ${logicalPosition})`
    );

    // Update current position in animation state
    updateMovementAnimation(replayId, state => {
        state.currentPosition = physicalPosition;
    });

    // Play piece move sound for each step
    audioSystem.playSound(SOUNDS.PIECE_MOVE).catch(err => {
        logger.warn('Failed to play piece move sound:', err);
    });

    // Wait for this step to complete
    await delay(100);

    // Check if animation was cancelled
    if (isAnimationCancelled(replayId)) {
        logger.debug(`[MovementAnimation] Animation ${replayId} was cancelled`);
        return false;
    }

    return true;
}

/**
 * Animate piece moving step by step through each space
 * Moves counterclockwise around the board following the game's movement order
 * Handles both forward (positive) and backward (negative) movement
 */
async function animateStepwiseMovement(replayId: string): Promise<void> {
    const getState = () => get(movementAnimations).get(replayId);
    const state = getState();
    if (!state) {
        logger.warn(`[MovementAnimation] No state found for replay ${replayId}`);
        return;
    }

    const { replay } = state;
    const spaces = replay.spaces;

    // Validate spaces value - fail fast if invalid
    validateSpaces(spaces, replay);

    const isBackward = spaces < 0;
    const absSpaces = Math.abs(spaces);
    const direction = isBackward ? 'backward' : 'forward';

    logger.debug(
        `[MovementAnimation] Starting stepwise movement: ${absSpaces} spaces ${direction} from ${replay.fromPosition} to ${replay.toPosition}`
    );

    // Start from the logical position of the starting physical position
    let currentLogicalPosition = physicalToLogical(replay.fromPosition);

    for (let i = 0; i < absSpaces; i++) {
        if (isBackward) {
            // Move backward in logical space (clockwise on the board)
            currentLogicalPosition =
                (currentLogicalPosition - 1 + GALACTOPOLY_CONSTANTS.BOARD_SIZE) % GALACTOPOLY_CONSTANTS.BOARD_SIZE;
        } else {
            // Move forward in logical space (counterclockwise on the board)
            currentLogicalPosition = (currentLogicalPosition + 1) % GALACTOPOLY_CONSTANTS.BOARD_SIZE;
        }

        // Convert back to physical position for display
        const currentPhysicalPosition = logicalToPhysical(currentLogicalPosition);

        // Animate this step
        const shouldContinue = await animateStep(
            replayId,
            i + 1,
            absSpaces,
            currentPhysicalPosition,
            currentLogicalPosition
        );
        if (!shouldContinue) {
            return;
        }
    }

    logger.debug(`[MovementAnimation] Stepwise movement complete`);
}

/**
 * Animate piece moving diagonally (for "go to prison")
 */
async function animateDiagonalMovement(replayId: string): Promise<void> {
    const getState = () => get(movementAnimations).get(replayId);
    const state = getState();
    if (!state) return;

    const { replay } = state;

    // Ensure piece is at starting position (fromPosition) at the start of diagonal animation
    // This is important when this animation follows a stepwise animation
    updateMovementAnimation(replayId, state => {
        state.currentPosition = replay.fromPosition;
    });

    // Small delay to ensure the position update is rendered before CSS animation starts
    await delay(50);

    // Keep piece at starting position during most of the animation
    // The CSS animation (pieceMoveDiagonal) provides the visual effect
    // Only update to target position near the end to ensure smooth transition
    logger.debug(`[MovementAnimation] *** DIAGONAL ANIMATION *** from ${replay.fromPosition} to ${replay.toPosition}`);

    // Wait for most of the diagonal animation (1.3 seconds)
    // The piece stays at fromPosition during this time, allowing CSS animation to show
    await delay(1300);

    // Update to target position near the end of animation
    updateMovementAnimation(replayId, state => {
        state.currentPosition = replay.toPosition;
    });

    // Wait a bit more for the final transition
    await delay(200);
}
