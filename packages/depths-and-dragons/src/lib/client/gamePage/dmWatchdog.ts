import type { DmPhase } from '#lib/client/dmPhase.js';
import { DM_CLIENT_WATCHDOG_MS } from '@dnd/game-core/turn/sessionConstants';
import { DM_WATCHDOG_CHECK_MS, POST_DM_SYNC_DELAY_MS } from './constants';

export type DmWatchdogCallbacks = {
    getDmPhase: () => DmPhase;
    getDmTurnStartedAt: () => number | null;
    onWatchdogFired: (message: string) => void;
    onPostDmSync: () => void;
    shouldPostDmSync: () => boolean;
};

export function createDmWatchdog(callbacks: DmWatchdogCallbacks) {
    let watchdogId: ReturnType<typeof setInterval> | null = null;
    let postDmSyncTimer: ReturnType<typeof setTimeout> | null = null;

    function stopWatchdog(): void {
        if (watchdogId !== null) {
            clearInterval(watchdogId);
            watchdogId = null;
        }
    }

    function startWatchdog(): void {
        stopWatchdog();
        watchdogId = setInterval(() => {
            const dmPhase = callbacks.getDmPhase();
            const startedAt = callbacks.getDmTurnStartedAt();
            if (dmPhase === 'idle' || dmPhase === 'error' || startedAt === null) return;
            const elapsed = Date.now() - startedAt;
            if (elapsed < DM_CLIENT_WATCHDOG_MS) return;
            console.warn('[DndGame] DM client watchdog fired', { dmPhase, elapsed });
            callbacks.onWatchdogFired(
                `No DM response after ${Math.round(elapsed / 1000)}s — check session worker logs`
            );
            stopWatchdog();
        }, DM_WATCHDOG_CHECK_MS);
    }

    function cancelPostDmSync(): void {
        if (postDmSyncTimer !== null) {
            clearTimeout(postDmSyncTimer);
            postDmSyncTimer = null;
        }
    }

    function schedulePostDmSync(): void {
        cancelPostDmSync();
        postDmSyncTimer = setTimeout(() => {
            postDmSyncTimer = null;
            if (callbacks.shouldPostDmSync()) callbacks.onPostDmSync();
        }, POST_DM_SYNC_DELAY_MS);
    }

    function dispose(): void {
        stopWatchdog();
        cancelPostDmSync();
    }

    return { startWatchdog, stopWatchdog, schedulePostDmSync, cancelPostDmSync, dispose };
}
