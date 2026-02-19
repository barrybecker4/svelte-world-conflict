/**
 * Queue management for movement animations
 * Handles queuing and sequencing animations for players
 */

import { get } from 'svelte/store';
import type { MovementReplay } from '$lib/game/entities/gameTypes';
import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';
import { movementAnimations, type MovementAnimationState } from '../movementAnimationStore';
import { playMovementAnimation } from './animationPlayback';
import { logger } from 'multiplayer-framework/shared';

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
 * Helper delay function
 */
function delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Queue a movement replay for animation
 */
export function queueMovementReplay(replay: MovementReplay): void {
    // Skip if we've already processed this replay
    if (processedReplayIds.has(replay.id)) {
        logger.debug(`[MovementAnimation] Skipping already processed replay: ${replay.id}`);
        return;
    }

    // Validate replay data - fail fast on invalid data
    // Note: spaces should always be positive (0 to BOARD_SIZE) as negative values are converted
    // to positive wrapped values when creating the replay. However, we allow negative values
    // for backwards movement animation, which will be handled in animationPlayback.
    if (replay.spaces < -GALACTOPOLY_CONSTANTS.BOARD_SIZE || replay.spaces > GALACTOPOLY_CONSTANTS.BOARD_SIZE) {
        throw new Error(
            `[MovementAnimation] Invalid spaces value: ${replay.spaces} (expected -${GALACTOPOLY_CONSTANTS.BOARD_SIZE} to ${GALACTOPOLY_CONSTANTS.BOARD_SIZE}). Replay: ${JSON.stringify(replay)}`
        );
    }

    // Validate positions are within board bounds (0 to BOARD_SIZE-1)
    if (
        replay.fromPosition < 0 ||
        replay.fromPosition >= GALACTOPOLY_CONSTANTS.BOARD_SIZE ||
        replay.toPosition < 0 ||
        replay.toPosition >= GALACTOPOLY_CONSTANTS.BOARD_SIZE
    ) {
        throw new Error(
            `[MovementAnimation] Invalid position values: from=${replay.fromPosition}, to=${replay.toPosition}. Replay: ${JSON.stringify(replay)}`
        );
    }

    processedReplayIds.add(replay.id);

    logger.debug(
        `[MovementAnimation] Queueing replay for player ${replay.playerSlotIndex}: ${replay.fromPosition} -> ${replay.toPosition} (${replay.spaces} spaces)`
    );

    const state: MovementAnimationState = {
        replay,
        phase: 'dice-rolling', // Start in dice-rolling phase
        currentPosition: replay.fromPosition, // Keep at starting position during dice roll
        targetPosition: replay.toPosition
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
        logger.debug(
            `[MovementAnimation] Player ${replay.playerSlotIndex} has active animation, queueing replay ${replay.id}`
        );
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
        logger.warn(`[MovementAnimation] No state found for replay ${replayId}`);
        return;
    }

    const { replay } = state;

    // Mark this player as having an active animation
    activePlayerAnimations.set(replay.playerSlotIndex, replayId);

    // Start the animation sequence asynchronously
    playMovementAnimation(replayId)
        .catch(err => {
            logger.error('[MovementAnimation] Error playing animation:', err);
            // Ensure cleanup on error - remove from store and active tracking
            movementAnimations.update(map => {
                map.delete(replayId);
                return new Map(map);
            });
            activePlayerAnimations.delete(replay.playerSlotIndex);
        })
        .then(() => {
            // When animation completes (including the 500ms delay), remove from store and handle next queued replay
            movementAnimations.update(map => {
                map.delete(replayId);
                return new Map(map);
            });
            // Handle next queued replay
            handleNextQueuedReplay(replay.playerSlotIndex).catch(err => {
                logger.error('[MovementAnimation] Error handling next queued replay:', err);
            });
        });
}

/**
 * Handle the next queued replay for a player
 */
export async function handleNextQueuedReplay(playerSlotIndex: number): Promise<void> {
    // Remove the completed animation from active tracking
    activePlayerAnimations.delete(playerSlotIndex);

    // Check if there's a queued replay for this player
    const queue = playerReplayQueues.get(playerSlotIndex);
    if (queue && queue.length > 0) {
        const nextReplayId = queue.shift()!;
        logger.debug(`[MovementAnimation] Starting next queued replay ${nextReplayId} for player ${playerSlotIndex}`);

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
 * Clear all queue state
 */
export function clearQueueState(): void {
    processedReplayIds.clear();
    playerReplayQueues.clear();
    activePlayerAnimations.clear();
}

/**
 * Check if a replay has been processed
 */
export function isReplayProcessed(replayId: string): boolean {
    return processedReplayIds.has(replayId);
}

/**
 * Check if a replay is the active animation for a player
 */
export function isActiveAnimation(playerSlotIndex: number, replayId: string): boolean {
    return activePlayerAnimations.get(playerSlotIndex) === replayId;
}
