import type { SnakeAction } from '$lib/game/actions/types';
import type { SnakeState } from '$lib/game/entities/gameTypes';
import { SNAKE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { SnakeSyncClient } from '$lib/client/sync/SnakeSyncClient';

export interface LocalSnakeSession {
    start(): void;
    destroy(): void;
    submit(action: SnakeAction): void;
}

/**
 * Browser-authoritative play loop for `playMode: local` (≤1 human).
 * Drives tickFrame locally; turns/resign apply through the same sync client as room play.
 */
export function createLocalSnakeSession(options: {
    sync: SnakeSyncClient;
    onFinished: (state: SnakeState) => void;
    tickMs?: number;
}): LocalSnakeSession {
    const tickMs = options.tickMs ?? SNAKE_CONSTANTS.TICK_MS;
    let timer: ReturnType<typeof setInterval> | null = null;
    let finishedReported = false;

    function apply(action: SnakeAction): void {
        const snap = options.sync.getSnapshot();
        if (!snap.state || snap.state.phase === 'finished') return;

        if (action.type === 'tickFrame') {
            options.sync.applyLocalAction(action);
        } else {
            const result = options.sync.applyAction(snap.localSeq + 1, action);
            if (result !== 'ok') return;
        }

        const next = options.sync.getSnapshot().state;
        if (next?.phase === 'finished' && !finishedReported) {
            finishedReported = true;
            options.onFinished(next);
        }
    }

    return {
        start() {
            if (timer !== null) return;
            timer = setInterval(() => {
                apply({ type: 'tickFrame' });
            }, tickMs);
        },

        destroy() {
            if (timer !== null) {
                clearInterval(timer);
                timer = null;
            }
        },

        submit(action: SnakeAction) {
            if (action.type === 'tickFrame' || action.type === 'idleTimeout') return;
            apply(action);
        }
    };
}
