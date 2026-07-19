import { get } from 'svelte/store';
import { gameState } from '$lib/client/stores/gameStateStore';
import { logger } from 'multiplayer-framework/shared';
import { getNextArmadaArrivalDelayMs } from './armadaArrivalScheduler';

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
 * Also schedules a one-shot wakeup near the next armada arrivalTime so
 * battles resolve shortly after visual landing (not only on the 2s poll).
 *
 * @param processEvents Called periodically to process pending game events and sync state.
 * @returns Cleanup function that stops the interval and removes activity listeners.
 */
export function startGalacticEventKeepAlive(processEvents: () => Promise<void>): () => void {
    const INACTIVITY_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes
    const KEEP_ALIVE_INTERVAL_MS = 2 * 1000; // 2 seconds - backup when no arrival wakeup
    let lastActivityTime = Date.now();
    let isTabVisible = true;
    let intervalId: ReturnType<typeof setInterval> | null = null;
    let arrivalTimeoutId: ReturnType<typeof setTimeout> | null = null;
    let processing = false;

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
            scheduleArrivalWakeup();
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

    function clearArrivalWakeup() {
        if (arrivalTimeoutId) {
            clearTimeout(arrivalTimeoutId);
            arrivalTimeoutId = null;
        }
    }

    function shouldProcess(): boolean {
        const currentState = get(gameState);
        if (currentState?.status === 'COMPLETED') {
            return false;
        }
        if (!isTabVisible) {
            return false;
        }
        const timeSinceActivity = Date.now() - lastActivityTime;
        if (timeSinceActivity > INACTIVITY_TIMEOUT_MS) {
            return false;
        }
        return true;
    }

    async function triggerProcessEvents(): Promise<void> {
        if (processing || !shouldProcess()) {
            return;
        }
        processing = true;
        try {
            await processEvents();
        } catch (error) {
            logger.debug('Event processing trigger failed (non-critical):', error);
        } finally {
            processing = false;
            scheduleArrivalWakeup();
        }
    }

    function scheduleArrivalWakeup(): void {
        clearArrivalWakeup();

        if (!shouldProcess()) {
            return;
        }

        const currentState = get(gameState);
        if (currentState?.status === 'COMPLETED') {
            return;
        }

        const delayMs = getNextArmadaArrivalDelayMs(currentState?.armadas ?? []);
        if (delayMs === null) {
            return;
        }

        arrivalTimeoutId = setTimeout(() => {
            arrivalTimeoutId = null;
            void triggerProcessEvents();
        }, delayMs);
    }

    logger.debug('Starting lightweight event processing keep-alive');
    intervalId = setInterval(async () => {
        const currentState = get(gameState);
        if (currentState?.status === 'COMPLETED') {
            logger.debug('Game completed - stopping event processing keep-alive');
            stopInterval();
            clearArrivalWakeup();
            cleanupListeners();
            return;
        }

        if (!isTabVisible) {
            logger.debug('Tab hidden - pausing event processing keep-alive');
            return;
        }

        const timeSinceActivity = Date.now() - lastActivityTime;
        if (timeSinceActivity > INACTIVITY_TIMEOUT_MS) {
            logger.debug(
                `Inactive for ${Math.round(timeSinceActivity / 1000)}s - stopping event processing keep-alive`
            );
            stopInterval();
            clearArrivalWakeup();
            cleanupListeners();
            return;
        }

        await triggerProcessEvents();
    }, KEEP_ALIVE_INTERVAL_MS);

    const unsubscribeGameState = gameState.subscribe(() => {
        scheduleArrivalWakeup();
    });
    scheduleArrivalWakeup();

    return () => {
        stopInterval();
        clearArrivalWakeup();
        unsubscribeGameState();
        cleanupListeners();
    };
}
