/**
 * Plays back movement replays received from the server
 * Each replay contains the movement sequence (dice roll, piece movement)
 */

import { writable, get, type Writable } from 'svelte/store';
import type { MovementReplay } from '#lib/game/entities/gameTypes.js';
import {
    queueMovementReplay as queueReplay,
    clearQueueState,
    isReplayProcessed,
    handleNextQueuedReplay,
    isActiveAnimation
} from './movementAnimation/queueManager';
import { logger } from 'multiplayer-framework/shared';

/**
 * Animation state for displaying a movement
 */
export interface MovementAnimationState {
    replay: MovementReplay;
    /** queued = waiting to start; keeps token at fromPosition without pinning turn UI */
    phase: 'queued' | 'dice-rolling' | 'moving' | 'done';
    currentPosition: number; // Current animated position
    targetPosition: number; // Final position
}

/**
 * Store for active movement animations (keyed by replay id)
 */
export const movementAnimations: Writable<Map<string, MovementAnimationState>> = writable(new Map());

/**
 * Helper function to update a movement animation state
 */
export function updateMovementAnimation(replayId: string, updater: (state: MovementAnimationState) => void): void {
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
    queueReplay(replay);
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
    if (playerSlotIndex !== undefined && isActiveAnimation(playerSlotIndex, replayId)) {
        handleNextQueuedReplay(playerSlotIndex).catch(err => {
            logger.error('[MovementAnimation] Error handling next queued replay:', err);
        });
    }
}

/**
 * Clear all movement animations
 */
export function clearAllMovementAnimations(): void {
    movementAnimations.set(new Map());
    clearQueueState();
}

/**
 * Process new movement replays from game state
 */
export function processNewMovementReplays(replays: MovementReplay[]): void {
    for (const replay of replays) {
        if (!isReplayProcessed(replay.id)) {
            try {
                queueMovementReplay(replay);
            } catch (error) {
                // Fail fast - log error and rethrow to surface the bug
                logger.error('[MovementAnimation] Failed to queue replay:', error);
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
 * Check if any player is currently animating
 */
export function isAnyPlayerAnimating(): boolean {
    const animations = get(movementAnimations);
    for (const anim of animations.values()) {
        if (anim.phase !== 'done') {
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
