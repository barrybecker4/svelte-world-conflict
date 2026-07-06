import { get } from 'svelte/store';
import { gameState } from '$lib/client/stores/gameStateStore';
import { logger } from 'multiplayer-framework/shared';

/**
 * Lightweight keep-alive for event processing.
 *
 * Events are primarily processed on-demand when:
 * - Game state is loaded via API calls
 * - Player actions occur (send armada, build ships, etc.)
 *
 * This keep-alive only runs when:
 * - Tab is visible (not hidden)
 * - Game is active (not completed)
 * - Less than 10 minutes since last user activity
 *
 * Stops automatically when tab is hidden or after inactivity.
 *
 * @param processEvents Called periodically to process pending game events and sync state.
 * @returns Cleanup function that stops the interval and removes activity listeners.
 */
export function startGalacticEventKeepAlive(processEvents: () => Promise<void>): () => void {
    const INACTIVITY_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes
    const KEEP_ALIVE_INTERVAL_MS = 2 * 1000; // 2 seconds - ensures events are processed quickly
    let lastActivityTime = Date.now();
    let isTabVisible = true;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    const updateActivity = () => {
        lastActivityTime = Date.now();
    };
    const activityEvents = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart', 'click'];
    activityEvents.forEach(event => {
        document.addEventListener(event, updateActivity, { passive: true });
    });

    const handleVisibilityChange = () => {
        isTabVisible = !document.hidden;
        if (isTabVisible) {
            lastActivityTime = Date.now(); // Reset on tab focus
        }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    function cleanupListeners() {
        activityEvents.forEach(event => {
            document.removeEventListener(event, updateActivity);
        });
        document.removeEventListener('visibilitychange', handleVisibilityChange);
    }

    function stopInterval() {
        if (intervalId) {
            clearInterval(intervalId);
            intervalId = null;
        }
    }

    logger.debug('Starting lightweight event processing keep-alive');
    intervalId = setInterval(async () => {
        // Stop if game is completed
        const currentState = get(gameState);
        if (currentState?.status === 'COMPLETED') {
            logger.debug('Game completed - stopping event processing keep-alive');
            stopInterval();
            cleanupListeners();
            return;
        }

        // Stop if tab is hidden
        if (!isTabVisible) {
            logger.debug('Tab hidden - pausing event processing keep-alive');
            return;
        }

        // Stop if inactive for too long
        const timeSinceActivity = Date.now() - lastActivityTime;
        if (timeSinceActivity > INACTIVITY_TIMEOUT_MS) {
            logger.debug(
                `Inactive for ${Math.round(timeSinceActivity / 1000)}s - stopping event processing keep-alive`
            );
            stopInterval();
            cleanupListeners();
            return;
        }

        // Trigger event processing (non-blocking, errors are handled server-side)
        try {
            await processEvents();
        } catch (error) {
            logger.debug('Event processing trigger failed (non-critical):', error);
        }
    }, KEEP_ALIVE_INTERVAL_MS);

    // Clean up on component destroy
    return () => {
        stopInterval();
        cleanupListeners();
    };
}
