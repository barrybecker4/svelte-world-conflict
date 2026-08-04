/**
 * Generic client-side action-sync shell (ADR 0005).
 *
 * Games supply reduce (+ optional clone / hooks); this module owns seq gap,
 * snapshot freshness, and local state bookkeeping.
 */

import { detectSeqGap, shouldApplySnapshot } from './seq';

export type ActionSyncApplyResult = 'ok' | 'duplicate' | 'stale' | 'gap' | 'no_state';

export interface ActionSyncSnapshot<TState> {
    state: TState | null;
    localSeq: number;
    prevState: TState | null;
}

export type ActionSyncStateChange<TState, TAction> = (
    state: TState,
    prev: TState | null,
    action?: TAction
) => void;

export interface ActionSyncClientConfig<TState, TAction> {
    reduce: (state: TState, action: TAction) => void;
    clone?: (state: TState) => TState;
    getActionSeq?: (state: TState) => number;
    /**
     * How previous state is stored / passed to onChange.
     * - `reference` (default): pass the prior state object (tank-battle style)
     * - `clone`: deep-clone prev into snapshot.prevState (world-conflict style)
     * - `none`: never track or pass prev
     */
    prevMode?: 'none' | 'reference' | 'clone';
    /** Mutate or normalize a cloned snapshot before it becomes local state. */
    afterCloneSnapshot?: (state: TState) => void;
    /** Replace default reduce; mutate `next` in place. */
    applyActionToState?: (next: TState, action: TAction, seq: number) => void;
    /**
     * Called when incoming seq is a duplicate/stale. May mutate state
     * (e.g. presentation-only updates) and must return the apply result.
     */
    onDuplicate?: (ctx: {
        action: TAction;
        seq: number;
        state: TState | null;
        prevState: TState | null;
        localSeq: number;
        notify: ActionSyncStateChange<TState, TAction>;
    }) => ActionSyncApplyResult;
    /**
     * When true, seq < localSeq returns `'stale'` instead of `'duplicate'`.
     * Default false (galactic-conflict / boolean applyAction callers).
     */
    reportStale?: boolean;
}

function defaultClone<TState>(state: TState): TState {
    return JSON.parse(JSON.stringify(state)) as TState;
}

function defaultGetActionSeq(state: { actionSeq?: number }): number {
    return state.actionSeq ?? 0;
}

export class ActionSyncClient<TState, TAction> {
    private syncState: ActionSyncSnapshot<TState> = {
        state: null,
        localSeq: 0,
        prevState: null
    };

    private onChange: ActionSyncStateChange<TState, TAction> | null = null;
    private readonly clone: (state: TState) => TState;
    private readonly getActionSeq: (state: TState) => number;
    private readonly prevMode: 'none' | 'reference' | 'clone';
    private readonly reduce: (state: TState, action: TAction) => void;
    private readonly afterCloneSnapshot?: (state: TState) => void;
    private readonly applyActionToState?: (next: TState, action: TAction, seq: number) => void;
    private readonly onDuplicate?: ActionSyncClientConfig<TState, TAction>['onDuplicate'];
    private readonly reportStale: boolean;

    constructor(config: ActionSyncClientConfig<TState, TAction>) {
        this.reduce = config.reduce;
        this.clone = config.clone ?? defaultClone;
        this.getActionSeq = config.getActionSeq ?? (defaultGetActionSeq as (state: TState) => number);
        this.prevMode = config.prevMode ?? 'reference';
        this.afterCloneSnapshot = config.afterCloneSnapshot;
        this.applyActionToState = config.applyActionToState;
        this.onDuplicate = config.onDuplicate;
        this.reportStale = config.reportStale ?? false;
    }

    getSnapshot(): ActionSyncSnapshot<TState> {
        return this.syncState;
    }

    onStateChange(callback: ActionSyncStateChange<TState, TAction>): void {
        this.onChange = callback;
    }

    private notify(state: TState, prev: TState | null, action?: TAction): void {
        if (action !== undefined) {
            this.onChange?.(state, prev, action);
        } else {
            this.onChange?.(state, prev);
        }
    }

    private capturePrev(current: TState | null): TState | null {
        if (this.prevMode === 'none' || current == null) {
            return null;
        }
        if (this.prevMode === 'clone') {
            return this.clone(current);
        }
        return current;
    }

    applySnapshot(
        gameState: TState,
        seq: number,
        lastUpdateAt?: number,
        notifyAction?: TAction
    ): void {
        if (!gameState) {
            return;
        }

        if (this.syncState.state && !shouldApplySnapshot(this.syncState.localSeq, seq, lastUpdateAt, undefined)) {
            return;
        }

        const prev = this.capturePrev(this.syncState.state);
        const next = this.clone(gameState);
        this.afterCloneSnapshot?.(next);

        this.syncState = {
            state: next,
            localSeq: seq,
            prevState: this.prevMode === 'none' ? null : prev
        };
        this.notify(next, prev, notifyAction);
    }

    applyAction(seq: number, action: TAction, lastUpdateAt?: number): ActionSyncApplyResult {
        const gap = detectSeqGap(this.syncState.localSeq, seq);
        if (gap.kind === 'duplicate') {
            const result: ActionSyncApplyResult =
                this.reportStale && seq < this.syncState.localSeq ? 'stale' : 'duplicate';
            if (this.onDuplicate) {
                return this.onDuplicate({
                    action,
                    seq,
                    state: this.syncState.state,
                    prevState: this.syncState.prevState,
                    localSeq: this.syncState.localSeq,
                    notify: (state, prev, a) => this.notify(state, prev, a)
                });
            }
            return result;
        }
        if (gap.kind === 'gap') {
            return 'gap';
        }

        if (!this.syncState.state) {
            return 'no_state';
        }

        void lastUpdateAt;

        const prev = this.capturePrev(this.syncState.state);
        const next = this.clone(this.syncState.state);
        if (this.applyActionToState) {
            this.applyActionToState(next, action, seq);
        } else {
            this.reduce(next, action);
        }

        this.syncState.state = next;
        this.syncState.localSeq = seq;
        this.syncState.prevState = this.prevMode === 'none' ? null : prev;
        this.notify(next, prev, action);
        return 'ok';
    }

    /**
     * Accept a contiguous seq without reducing (client-drive: buffer action until atTick).
     */
    advanceSeq(seq: number): ActionSyncApplyResult {
        const gap = detectSeqGap(this.syncState.localSeq, seq);
        if (gap.kind === 'duplicate') {
            return this.reportStale && seq < this.syncState.localSeq ? 'stale' : 'duplicate';
        }
        if (gap.kind === 'gap') {
            return 'gap';
        }
        if (!this.syncState.state) {
            return 'no_state';
        }
        this.syncState.localSeq = seq;
        return 'ok';
    }

    /** Reduce locally without seq checks (ticks / buffered atTick actions). */
    applyLocalAction(action: TAction): void {
        if (!this.syncState.state) return;
        const prev = this.capturePrev(this.syncState.state);
        const next = this.clone(this.syncState.state);
        this.reduce(next, action);
        this.syncState.state = next;
        this.syncState.localSeq = this.getActionSeq(next);
        this.syncState.prevState = this.prevMode === 'none' ? null : prev;
        this.notify(next, prev, action);
    }

    async resyncFromRoom(
        loadGame: (gameId: string) => Promise<{
            gameState?: TState;
            actionSeq?: number;
            lastUpdateAt?: number;
        } | null>,
        gameId: string,
        resolveSeq?: (loaded: {
            gameState: TState;
            actionSeq?: number;
            lastUpdateAt?: number;
        }) => { seq: number; lastUpdateAt?: number }
    ): Promise<void> {
        const loaded = await loadGame(gameId);
        const gs = loaded?.gameState;
        if (!gs) {
            return;
        }
        if (resolveSeq) {
            const resolved = resolveSeq({ gameState: gs, actionSeq: loaded.actionSeq, lastUpdateAt: loaded.lastUpdateAt });
            this.applySnapshot(gs, resolved.seq, resolved.lastUpdateAt);
            return;
        }
        this.applySnapshot(gs, loaded.actionSeq ?? this.getActionSeq(gs), loaded.lastUpdateAt);
    }

    reset(initial: TState, seq?: number): void {
        const state = this.clone(initial);
        this.syncState = {
            state,
            localSeq: seq ?? this.getActionSeq(state),
            prevState: null
        };
        this.notify(state, null);
    }
}

export function createActionSyncClient<TState, TAction>(
    config: ActionSyncClientConfig<TState, TAction>
): ActionSyncClient<TState, TAction> {
    return new ActionSyncClient(config);
}
