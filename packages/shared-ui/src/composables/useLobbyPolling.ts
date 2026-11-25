/**
 * Composable for managing lobby polling with visibility change handling
 * Stops polling when page is hidden, resumes when visible
 */

import { onMount } from 'svelte';

export interface UseLobbyPollingOptions {
    pollInterval?: number; // Default: 5000ms
    onPoll: () => void | Promise<void>;
}

export function useLobbyPolling(options: UseLobbyPollingOptions) {
    const { pollInterval = 5000, onPoll } = options;

    let pollIntervalId: ReturnType<typeof setInterval> | null = null;
    let visibilityChangeHandler: (() => void) | null = null;

    function startPolling() {
        // Only start polling if page is visible
        if (typeof document !== 'undefined' && !document.hidden) {
            pollIntervalId = setInterval(() => {
                onPoll();
            }, pollInterval);
        }
    }

    function stopPolling() {
        if (pollIntervalId) {
            clearInterval(pollIntervalId);
            pollIntervalId = null;
        }
    }

    // Prefer onMount cleanup over onDestroy (SSR-safe across duplicate svelte copies).
    onMount(() => {
        startPolling();

        // Stop polling when page is hidden, resume when visible
        if (typeof document !== 'undefined') {
            visibilityChangeHandler = () => {
                if (document.hidden) {
                    stopPolling();
                } else {
                    // Only start if we're not already polling
                    if (!pollIntervalId) {
                        startPolling();
                    }
                }
            };
            document.addEventListener('visibilitychange', visibilityChangeHandler);
        }

        return () => {
            stopPolling();
            if (visibilityChangeHandler && typeof document !== 'undefined') {
                document.removeEventListener('visibilitychange', visibilityChangeHandler);
                visibilityChangeHandler = null;
            }
        };
    });

    return {
        startPolling,
        stopPolling
    };
}
