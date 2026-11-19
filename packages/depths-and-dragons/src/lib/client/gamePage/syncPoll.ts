import { needsSyncPoll, syncPollIntervalMs, type SyncPollContext } from '#lib/client/game/gamePhaseResolver.js';
import { SILENT_LOAD_FAILURE_THRESHOLD } from './constants';

export type SyncPollCallbacks = {
    getContext: () => SyncPollContext;
    onPoll: () => Promise<void>;
    onPollFailure: (message: string, failureCount: number) => void;
};

export function createSyncPoll(callbacks: SyncPollCallbacks) {
    let pollId: ReturnType<typeof setInterval> | null = null;
    let failureCount = 0;

    function stop(): void {
        if (pollId !== null) {
            clearInterval(pollId);
            pollId = null;
        }
    }

    function resetFailures(): void {
        failureCount = 0;
    }

    function syncIfNeeded(): void {
        stop();
        const ctx = callbacks.getContext();
        if (typeof window === 'undefined' || !needsSyncPoll(ctx)) return;
        const intervalMs = syncPollIntervalMs(ctx);
        pollId = setInterval(() => {
            void callbacks
                .onPoll()
                .then(resetFailures)
                .catch(error => {
                    failureCount += 1;
                    const message = error instanceof Error ? error.message : 'Background sync failed';
                    callbacks.onPollFailure(message, failureCount);
                });
        }, intervalMs);
    }

    function shouldFailLoud(ctx: SyncPollContext, failures: number): boolean {
        return ctx.uiPhase === 'playing' && failures >= SILENT_LOAD_FAILURE_THRESHOLD;
    }

    return { syncIfNeeded, stop, resetFailures, shouldFailLoud };
}
