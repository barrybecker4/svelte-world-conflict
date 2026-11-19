/**
 * Queue management for movement animations
 * Handles queuing and sequencing animations — one at a time across all players
 * (Galactopoly is turn-based; parallel piece moves look wrong for consecutive AI turns).
 */

import { get } from 'svelte/store';
import type { MovementReplay } from '#lib/game/entities/gameTypes.js';
import { GALACTOPOLY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { movementAnimations, updateMovementAnimation, type MovementAnimationState } from '../movementAnimationStore';
import { playMovementAnimation } from './animationPlayback';
import { showOtherPlayerTurnBanner } from '../turnBannerStore';
import { logger } from 'multiplayer-framework/shared';

/**
 * Track which replays we've already started animating
 */
const processedReplayIds = new Set<string>();

/**
 * Global FIFO of replay IDs waiting to start (same or different players).
 */
const pendingStartQueue: string[] = [];

/**
 * Track which player currently has an active animation
 */
const activePlayerAnimations = new Map<number, string>(); // playerSlotIndex -> replayId

/** Pause between consecutive AI / player moves so turns read as sequential. */
const INTER_PLAYER_BUFFER_MS = 500;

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

    const willQueue = activePlayerAnimations.size > 0 || pendingStartQueue.length > 0;

    const state: MovementAnimationState = {
        replay,
        // Waiting replays stay 'queued' so turn UI / arrow pin the playing move, not the next one
        phase: willQueue ? 'queued' : 'dice-rolling',
        currentPosition: replay.fromPosition, // Keep at starting position until this replay plays
        targetPosition: replay.toPosition
    };

    // Set the state immediately so it's available for reactive statements
    // (keeps piece at fromPosition until this replay actually starts playing)
    movementAnimations.update(map => {
        map.set(replay.id, state);
        return new Map(map);
    });

    if (willQueue) {
        logger.debug(
            `[MovementAnimation] Animation in progress, queueing replay ${replay.id} for sequential playback`
        );
        pendingStartQueue.push(replay.id);
        return;
    }

    startAnimation(replay.id);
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

    // Claim the active slot before awaiting the banner so later replays queue instead of racing
    activePlayerAnimations.set(replay.playerSlotIndex, replayId);

    void (async () => {
        try {
            // Announce other players' turns before their dice/move (local uses "your turn to roll")
            await showOtherPlayerTurnBanner(replay.playerSlotIndex);

            // Promote queued → dice-rolling so turn UI / arrow pin this replay
            updateMovementAnimation(replayId, s => {
                s.phase = 'dice-rolling';
            });

            await playMovementAnimation(replayId);
        } catch (err) {
            logger.error('[MovementAnimation] Error playing animation:', err);
            movementAnimations.update(map => {
                map.delete(replayId);
                return new Map(map);
            });
            activePlayerAnimations.delete(replay.playerSlotIndex);
            return;
        }

        movementAnimations.update(map => {
            map.delete(replayId);
            return new Map(map);
        });
        handleNextQueuedReplay(replay.playerSlotIndex).catch(err => {
            logger.error('[MovementAnimation] Error handling next queued replay:', err);
        });
    })();
}

/**
 * Handle the next queued replay after one finishes
 */
export async function handleNextQueuedReplay(playerSlotIndex: number): Promise<void> {
    // Remove the completed animation from active tracking
    activePlayerAnimations.delete(playerSlotIndex);

    if (pendingStartQueue.length === 0) {
        return;
    }

    const nextReplayId = pendingStartQueue.shift()!;
    const nextState = get(movementAnimations).get(nextReplayId);
    const nextPlayerSlot = nextState?.replay.playerSlotIndex;
    const gapMs =
        nextPlayerSlot !== undefined && nextPlayerSlot !== playerSlotIndex ? INTER_PLAYER_BUFFER_MS : 100;

    logger.debug(
        `[MovementAnimation] Starting next queued replay ${nextReplayId} (player ${nextPlayerSlot}) after ${gapMs}ms`
    );

    await delay(gapMs);
    startAnimation(nextReplayId);
}

/**
 * Clear all queue state
 */
export function clearQueueState(): void {
    processedReplayIds.clear();
    pendingStartQueue.length = 0;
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

/** Test helper: how many replays are waiting to start */
export function getPendingStartQueueLength(): number {
    return pendingStartQueue.length;
}
