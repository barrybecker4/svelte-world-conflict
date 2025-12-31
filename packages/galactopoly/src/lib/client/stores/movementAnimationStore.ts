/**
 * Plays back movement replays received from the server
 * Each replay contains the movement sequence (dice roll, piece movement)
 */

import { writable, get, type Writable } from 'svelte/store';
import type { MovementReplay } from '$lib/game/entities/gameTypes';
import { physicalToLogical, logicalToPhysical } from '$lib/game/constants/movementOrder';
import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';
import { audioSystem, SOUNDS } from '$lib/client/audio';

/**
 * Animation state for displaying a movement
 */
export interface MovementAnimationState {
    replay: MovementReplay;
    phase: 'dice-rolling' | 'moving' | 'done';
    currentPosition: number; // Current animated position
    targetPosition: number; // Final position
}

/**
 * Store for active movement animations (keyed by replay id)
 */
export const movementAnimations: Writable<Map<string, MovementAnimationState>> = writable(new Map());

/**
 * Track which replays we've already started animating
 */
const processedReplayIds = new Set<string>();

/**
 * Queue for pending replays per player (to handle sequential animations)
 * Maps playerSlotIndex -> array of replay IDs waiting to be animated
 */
const playerReplayQueues = new Map<number, string[]>();

/**
 * Track which player currently has an active animation
 */
const activePlayerAnimations = new Map<number, string>(); // playerSlotIndex -> replayId

/**
 * Helper function to update a movement animation state
 */
function updateMovementAnimation(
    replayId: string,
    updater: (state: MovementAnimationState) => void
): void {
    movementAnimations.update(map => {
        const state = map.get(replayId);
        if (state) {
            updater(state);
        }
        return new Map(map);
    });
}

/**
 * Queue a movement replay for animation
 */
export function queueMovementReplay(replay: MovementReplay): void {
    // Skip if we've already processed this replay
    if (processedReplayIds.has(replay.id)) {
        console.log(`[MovementAnimation] Skipping already processed replay: ${replay.id}`);
        return;
    }

    // Validate replay data - fail fast on invalid data
    if (replay.spaces < 0 || replay.spaces > GALACTOPOLY_CONSTANTS.BOARD_SIZE) {
        throw new Error(`[MovementAnimation] Invalid spaces value: ${replay.spaces} (expected 0-${GALACTOPOLY_CONSTANTS.BOARD_SIZE}). Replay: ${JSON.stringify(replay)}`);
    }

    // Validate positions are within board bounds (0 to BOARD_SIZE-1)
    if (replay.fromPosition < 0 || replay.fromPosition >= GALACTOPOLY_CONSTANTS.BOARD_SIZE ||
        replay.toPosition < 0 || replay.toPosition >= GALACTOPOLY_CONSTANTS.BOARD_SIZE) {
        throw new Error(`[MovementAnimation] Invalid position values: from=${replay.fromPosition}, to=${replay.toPosition}. Replay: ${JSON.stringify(replay)}`);
    }

    processedReplayIds.add(replay.id);

    console.log(`[MovementAnimation] Queueing replay for player ${replay.playerSlotIndex}: ${replay.fromPosition} -> ${replay.toPosition} (${replay.spaces} spaces)`);

    const state: MovementAnimationState = {
        replay,
        phase: 'dice-rolling', // Start in dice-rolling phase
        currentPosition: replay.fromPosition, // Keep at starting position during dice roll
        targetPosition: replay.toPosition,
    };

    // Set the state immediately so it's available for reactive statements
    movementAnimations.update(map => {
        map.set(replay.id, state);
        return new Map(map);
    });

    // Check if this player already has an active animation
    const hasActiveAnimation = activePlayerAnimations.has(replay.playerSlotIndex);

    if (hasActiveAnimation) {
        // Queue this replay to start after the current one completes
        console.log(`[MovementAnimation] Player ${replay.playerSlotIndex} has active animation, queueing replay ${replay.id}`);
        if (!playerReplayQueues.has(replay.playerSlotIndex)) {
            playerReplayQueues.set(replay.playerSlotIndex, []);
        }
        playerReplayQueues.get(replay.playerSlotIndex)!.push(replay.id);
    } else {
        // Start the animation immediately
        startAnimation(replay.id);
    }
}

/**
 * Start an animation for a replay
 */
function startAnimation(replayId: string): void {
    const state = get(movementAnimations).get(replayId);
    if (!state) {
        console.warn(`[MovementAnimation] No state found for replay ${replayId}`);
        return;
    }

    const { replay } = state;

    // Mark this player as having an active animation
    activePlayerAnimations.set(replay.playerSlotIndex, replayId);

    // Start the animation sequence asynchronously
    playMovementAnimation(replayId).catch(err => {
        console.error('[MovementAnimation] Error playing animation:', err);
        // Ensure cleanup on error
        removeMovementAnimation(replayId);
    }).finally(() => {
        // When animation completes, check for queued replays
        // Call async function without await - it will handle the delay internally
        handleNextQueuedReplay(replay.playerSlotIndex).catch(err => {
            console.error('[MovementAnimation] Error handling next queued replay:', err);
        });
    });
}

/**
 * Handle the next queued replay for a player
 */
async function handleNextQueuedReplay(playerSlotIndex: number): Promise<void> {
    // Remove the completed animation from active tracking
    activePlayerAnimations.delete(playerSlotIndex);

    // Check if there's a queued replay for this player
    const queue = playerReplayQueues.get(playerSlotIndex);
    if (queue && queue.length > 0) {
        const nextReplayId = queue.shift()!;
        console.log(`[MovementAnimation] Starting next queued replay ${nextReplayId} for player ${playerSlotIndex}`);

        // Clean up empty queues
        if (queue.length === 0) {
            playerReplayQueues.delete(playerSlotIndex);
        }

        // Small delay to ensure previous animation's position update is rendered
        // This is especially important for diagonal animations that follow stepwise animations
        await delay(100);

        // Start the next animation
        startAnimation(nextReplayId);
    }
}

/**
 * Play the movement animation sequence
 */
async function playMovementAnimation(replayId: string): Promise<void> {
    const getState = () => get(movementAnimations).get(replayId);
    const state = getState();
    if (!state) {
        console.warn(`[MovementAnimation] No state found for replay ${replayId} at start of animation`);
        return;
    }

    const { replay } = state;

    console.log(`[MovementAnimation] Starting animation for player ${replay.playerSlotIndex}`);

    try {
        // Phase 1: Dice rolling animation (~1 second)
        if (replay.diceRoll) {
            updateMovementAnimation(replayId, state => {
                state.phase = 'dice-rolling';
            });

            // Wait for dice animation to complete (1 second)
            await delay(1000);
        }

        // Check if animation was cancelled during dice roll
        if (!get(movementAnimations).has(replayId)) {
            console.log(`[MovementAnimation] Animation ${replayId} was cancelled during dice roll`);
            return;
        }

        // Phase 2: Piece movement animation
        updateMovementAnimation(replayId, state => {
            state.phase = 'moving';
        });

        // Animate piece step-by-step through each space
        if (replay.isDiagonal) {
            // Diagonal movement (go to prison) - animate directly
            await animateDiagonalMovement(replayId);
        } else {
            // Normal movement - animate through each space
            await animateStepwiseMovement(replayId);
        }

        // Check if animation was cancelled during movement
        if (!get(movementAnimations).has(replayId)) {
            console.log(`[MovementAnimation] Animation ${replayId} was cancelled during movement`);
            return;
        }

        // Mark as done
        updateMovementAnimation(replayId, state => {
            state.phase = 'done';
            state.currentPosition = state.targetPosition;
        });
    } catch (err) {
        // Never leave an animation stuck "active" (it pins turn UI).
        console.error('[MovementAnimation] Unhandled error during animation playback:', err);
        updateMovementAnimation(replayId, state => {
            state.phase = 'done';
            state.currentPosition = state.targetPosition;
        });
    } finally {
        // Keep animation visible for a bit, then clean up (even on error)
        await delay(500);
        removeMovementAnimation(replayId);
    }
}

/**
 * Animate piece moving step by step through each space
 * Moves counterclockwise around the board following the game's movement order
 */
async function animateStepwiseMovement(replayId: string): Promise<void> {
    const getState = () => get(movementAnimations).get(replayId);
    const state = getState();
    if (!state) {
        console.warn(`[MovementAnimation] No state found for replay ${replayId}`);
        return;
    }

    const { replay } = state;
    const spaces = replay.spaces;
    const stepDuration = 300; // 300ms per space for better visibility

    // Validate spaces value - fail fast if invalid
    if (spaces <= 0 || spaces > GALACTOPOLY_CONSTANTS.BOARD_SIZE) {
        throw new Error(`[MovementAnimation] Invalid spaces value: ${spaces} (expected 1-${GALACTOPOLY_CONSTANTS.BOARD_SIZE}). Replay: ${JSON.stringify(replay)}`);
    }

    console.log(`[MovementAnimation] Starting stepwise movement: ${spaces} spaces from ${replay.fromPosition} to ${replay.toPosition}`);

    // Start from the logical position of the starting physical position
    let currentLogicalPosition = physicalToLogical(replay.fromPosition);

    for (let i = 0; i < spaces; i++) {
        // Move forward in logical space (counterclockwise on the board)
        currentLogicalPosition = (currentLogicalPosition + 1) % GALACTOPOLY_CONSTANTS.BOARD_SIZE;

        // Convert back to physical position for display
        const currentPhysicalPosition = logicalToPhysical(currentLogicalPosition);

        console.log(`[MovementAnimation] Step ${i + 1}/${spaces}: moving to position ${currentPhysicalPosition} (logical: ${currentLogicalPosition})`);

        // Update current position in animation state (using physical position)
        updateMovementAnimation(replayId, state => {
            state.currentPosition = currentPhysicalPosition;
        });

        // Play piece move sound for each step
        audioSystem.playSound(SOUNDS.PIECE_MOVE).catch(err => {
            console.warn('Failed to play piece move sound:', err);
        });

        // Wait for this step to complete
        await delay(stepDuration);

        // Check if animation was cancelled
        if (!get(movementAnimations).has(replayId)) {
            console.log(`[MovementAnimation] Animation ${replayId} was cancelled`);
            return;
        }
    }

    console.log(`[MovementAnimation] Stepwise movement complete`);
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
    console.log(`[MovementAnimation] Starting diagonal movement from ${replay.fromPosition} to ${replay.toPosition}`);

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

/**
 * Remove a movement animation
 */
export function removeMovementAnimation(replayId: string): void {
    const state = get(movementAnimations).get(replayId);
    const playerSlotIndex = state?.replay.playerSlotIndex;

    movementAnimations.update(map => {
        map.delete(replayId);
        return new Map(map);
    });

    // If this was an active animation, handle the next queued replay
    if (playerSlotIndex !== undefined && activePlayerAnimations.get(playerSlotIndex) === replayId) {
        // Call async function without await - it will handle the delay internally
        handleNextQueuedReplay(playerSlotIndex).catch(err => {
            console.error('[MovementAnimation] Error handling next queued replay:', err);
        });
    }
}

/**
 * Clear all movement animations
 */
export function clearAllMovementAnimations(): void {
    movementAnimations.set(new Map());
    processedReplayIds.clear();
    playerReplayQueues.clear();
    activePlayerAnimations.clear();
}

/**
 * Process new movement replays from game state
 */
export function processNewMovementReplays(replays: MovementReplay[]): void {
    for (const replay of replays) {
        if (!processedReplayIds.has(replay.id)) {
            try {
                queueMovementReplay(replay);
            } catch (error) {
                // Fail fast - log error and rethrow to surface the bug
                console.error('[MovementAnimation] Failed to queue replay:', error);
                throw error;
            }
        }
    }
}

/**
 * Get the current animated position for a player
 * Returns the animated position if there's an active animation, otherwise returns null
 * This function should be called within a reactive context
 */
export function getAnimatedPosition(playerSlotIndex: number): number | null {
    // Use get() to read current store value
    // Note: This won't be reactive unless called within a reactive context
    const animations = get(movementAnimations);
    for (const anim of animations.values()) {
        if (anim.replay.playerSlotIndex === playerSlotIndex && anim.phase !== 'done') {
            return anim.currentPosition;
        }
    }
    return null;
}

/**
 * Get animated position reactively (for use in Svelte components)
 * Returns a readable store that updates when the position changes
 */
export function getAnimatedPositionReactive(playerSlotIndex: number) {
    return {
        subscribe: (callback: (value: number | null) => void) => {
            return movementAnimations.subscribe(animations => {
                for (const anim of animations.values()) {
                    if (anim.replay.playerSlotIndex === playerSlotIndex && anim.phase !== 'done') {
                        callback(anim.currentPosition);
                        return;
                    }
                }
                callback(null);
            });
        }
    };
}

/**
 * Check if a player is currently animating
 */
export function isPlayerAnimating(playerSlotIndex: number): boolean {
    const animations = get(movementAnimations);
    for (const anim of animations.values()) {
        if (anim.replay.playerSlotIndex === playerSlotIndex && anim.phase !== 'done') {
            return true;
        }
    }
    return false;
}

/**
 * Check if a player is currently in the dice-rolling phase
 */
export function isPlayerInDiceRollingPhase(playerSlotIndex: number): boolean {
    const animations = get(movementAnimations);
    for (const anim of animations.values()) {
        if (anim.replay.playerSlotIndex === playerSlotIndex && anim.phase === 'dice-rolling') {
            return true;
        }
    }
    return false;
}

/**
 * Helper delay function
 */
function delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

