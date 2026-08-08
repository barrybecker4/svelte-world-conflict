import type { ActionSyncApplyResult } from '../shared/sync/actionSyncClient';

export interface LocalTickSyncPort<TState, TAction> {
    getSnapshot(): { state: TState | null; localSeq: number };
    applyLocalAction(action: TAction): void;
    applyAction(seq: number, action: TAction): ActionSyncApplyResult;
}

export interface LocalTickSession<TAction> {
    start(): void;
    destroy(): void;
    submit(action: TAction): void;
}

export interface LocalTickSessionConfig<TState, TAction extends { type: string }> {
    sync: LocalTickSyncPort<TState, TAction>;
    createTickAction: () => TAction;
    isFinished: (state: TState) => boolean;
    onFinished: (state: TState) => void;
    tickMs: number;
    /** Action types ignored by submit (defaults: tickFrame, idleTimeout). */
    ignoreSubmitTypes?: string[];
}

/**
 * Browser-authoritative play loop for `playMode: local` (≤1 human).
 * Drives ticks locally; player actions apply through the same sync client as room play.
 *
 * Uses a setTimeout chain (not setInterval) so a slow tick cannot backlog into a
 * multi-second catch-up storm that freezes the tab.
 */
export function createLocalTickSession<TState, TAction extends { type: string }>(
    options: LocalTickSessionConfig<TState, TAction>
): LocalTickSession<TAction> {
    const ignoreSubmit = new Set(options.ignoreSubmitTypes ?? ['tickFrame', 'idleTimeout']);
    let timer: ReturnType<typeof setTimeout> | null = null;
    let running = false;
    let finishedReported = false;

    function reportFinishedIfNeeded(): void {
        const next = options.sync.getSnapshot().state;
        if (!next || !options.isFinished(next) || finishedReported) return;
        finishedReported = true;
        options.onFinished(next);
    }

    function apply(action: TAction): void {
        const snap = options.sync.getSnapshot();
        if (!snap.state || options.isFinished(snap.state)) return;

        if (action.type === 'tickFrame') {
            options.sync.applyLocalAction(action);
        } else if (options.sync.applyAction(snap.localSeq + 1, action) !== 'ok') {
            return;
        }

        reportFinishedIfNeeded();
    }

    function scheduleNext(): void {
        if (!running) return;
        timer = setTimeout(() => {
            timer = null;
            apply(options.createTickAction());
            scheduleNext();
        }, options.tickMs);
    }

    return {
        start() {
            if (running) return;
            running = true;
            scheduleNext();
        },

        destroy() {
            running = false;
            if (timer === null) return;
            clearTimeout(timer);
            timer = null;
        },

        submit(action: TAction) {
            if (ignoreSubmit.has(action.type)) return;
            apply(action);
        }
    };
}
