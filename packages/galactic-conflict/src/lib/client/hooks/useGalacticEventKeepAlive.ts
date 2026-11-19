import { get } from 'svelte/store';
import { gameState } from '#lib/client/stores/gameStateStore.js';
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
 * - User was active recently, OR armadas are still in transit
 *
 * Inactivity must not permanently stop processing while fleets are airborne —
 * otherwise the client shows fleets parked on planets with no battle.
 *
 * Also schedules a one-shot wakeup at the next processable arrival time so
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
            void triggerProcessEvents();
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

    function hasArmadasInTransit(): boolean {
        return (get(gameState)?.armadas?.length ?? 0) > 0;
    }

    function shouldProcess(): boolean {
        const currentState = get(gameState);
        if (currentState?.status === 'COMPLETED') {
            return false;
        }
        if (!isTabVisible) {
            return false;
        }
        // Fleets in transit always need process-events — do not stall on idle timeout
        if (hasArmadasInTransit()) {
            return true;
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

        // Overdue armadas: rely on the 2s interval (avoid sync re-entry from triggerProcessEvents).
        if (delayMs === 0) {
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

        // Pause (do not tear down) when idle with no fleets — activity / new armadas resume
        if (!shouldProcess()) {
            logger.debug('Inactive with no armadas in transit - pausing event processing keep-alive');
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
