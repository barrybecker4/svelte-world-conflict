/**
 * Decision logic for refreshGame: should we trigger onGameStarted and should we reset the latch?
 * Extracted for testing the eventual-consistency race fix.
 */
export interface RefreshGameDecision {
    /** Should call triggerGameStartedOnce (and return early) */
    shouldTriggerStart: boolean;
    /** Should update game state with the fetched data */
    shouldUpdateGame: boolean;
    /** Should reset hasStarted flag (for eventual consistency recovery) */
    shouldResetLatch: boolean;
}

/**
 * Decide what to do when refreshGame completes.
 * @param status - The status from the fetched game data ('PENDING' or non-PENDING)
 * @param hasStarted - Current value of the hasStarted latch
 * @returns Decision object with booleans for each action
 */
export function decideRefreshActions(status: string, hasStarted: boolean): RefreshGameDecision {
    const isPending = status === 'PENDING';

    if (!isPending) {
        // Non-PENDING: trigger start and return early
        return {
            shouldTriggerStart: true,
            shouldUpdateGame: false,
            shouldResetLatch: false
        };
    }

    // PENDING: update game state
    // If hasStarted is already true but we're still here seeing PENDING,
    // reset the latch so the next non-PENDING poll will re-trigger onGameStarted.
    // This handles the eventual-consistency race where WebSocket gameStarted
    // arrives before KV updates.
    return {
        shouldTriggerStart: false,
        shouldUpdateGame: true,
        shouldResetLatch: hasStarted
    };
}
