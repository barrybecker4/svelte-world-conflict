import { afterEach, describe, expect, it, vi } from 'vitest';
import { createActionSyncClient } from '../shared/sync/actionSyncClient';
import { createLocalTickSession } from './localTickSession';

type Phase = 'playing' | 'finished';
type TestState = { phase: Phase; tick: number; actionSeq: number; heading: number };
type TestAction =
    | { type: 'tickFrame' }
    | { type: 'idleTimeout' }
    | { type: 'turn'; delta: number }
    | { type: 'resign' };

function reduce(state: TestState, action: TestAction): void {
    if (action.type === 'tickFrame') {
        state.tick += 1;
        state.actionSeq += 1;
        if (state.tick >= 3) state.phase = 'finished';
        return;
    }
    if (action.type === 'turn') {
        state.heading += action.delta;
        state.actionSeq += 1;
        return;
    }
    if (action.type === 'resign') {
        state.phase = 'finished';
        state.actionSeq += 1;
    }
}

describe('createLocalTickSession', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('advances ticks locally and reports finish', () => {
        vi.useFakeTimers();
        const sync = createActionSyncClient<TestState, TestAction>({
            reduce,
            clone: s => ({ ...s }),
            getActionSeq: s => s.actionSeq
        });
        sync.reset({ phase: 'playing', tick: 0, actionSeq: 0, heading: 0 });

        const onFinished = vi.fn();
        const session = createLocalTickSession({
            sync,
            createTickAction: () => ({ type: 'tickFrame' }),
            isFinished: s => s.phase === 'finished',
            onFinished,
            tickMs: 50
        });
        session.start();

        for (let i = 0; i < 10; i++) {
            vi.advanceTimersByTime(50);
            if (onFinished.mock.calls.length > 0) break;
        }

        expect(onFinished).toHaveBeenCalledOnce();
        expect(onFinished.mock.calls[0]![0].phase).toBe('finished');
        session.destroy();
    });

    it('applies player actions without a room session', () => {
        const sync = createActionSyncClient<TestState, TestAction>({
            reduce,
            clone: s => ({ ...s }),
            getActionSeq: s => s.actionSeq
        });
        sync.reset({ phase: 'playing', tick: 0, actionSeq: 0, heading: 0 });

        const session = createLocalTickSession({
            sync,
            createTickAction: () => ({ type: 'tickFrame' }),
            isFinished: s => s.phase === 'finished',
            onFinished: () => undefined,
            tickMs: 50
        });
        session.submit({ type: 'turn', delta: 1 });

        expect(sync.getSnapshot().state!.heading).toBe(1);
        session.destroy();
    });

    it('ignores tickFrame and idleTimeout on submit', () => {
        const sync = createActionSyncClient<TestState, TestAction>({
            reduce,
            clone: s => ({ ...s }),
            getActionSeq: s => s.actionSeq
        });
        sync.reset({ phase: 'playing', tick: 0, actionSeq: 0, heading: 0 });

        const session = createLocalTickSession({
            sync,
            createTickAction: () => ({ type: 'tickFrame' }),
            isFinished: s => s.phase === 'finished',
            onFinished: () => undefined,
            tickMs: 50
        });
        session.submit({ type: 'tickFrame' });
        session.submit({ type: 'idleTimeout' });

        expect(sync.getSnapshot().state!.tick).toBe(0);
        session.destroy();
    });

    it('does not schedule further ticks after destroy during a slow tick window', () => {
        vi.useFakeTimers();
        const sync = createActionSyncClient<TestState, TestAction>({
            reduce,
            clone: s => ({ ...s }),
            getActionSeq: s => s.actionSeq
        });
        sync.reset({ phase: 'playing', tick: 0, actionSeq: 0, heading: 0 });

        const session = createLocalTickSession({
            sync,
            createTickAction: () => ({ type: 'tickFrame' }),
            isFinished: s => s.phase === 'finished',
            onFinished: () => undefined,
            tickMs: 50
        });
        session.start();
        vi.advanceTimersByTime(50);
        expect(sync.getSnapshot().state!.tick).toBe(1);

        session.destroy();
        vi.advanceTimersByTime(500);
        expect(sync.getSnapshot().state!.tick).toBe(1);
    });

    it('reports tick timing samples', () => {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        const sync = createActionSyncClient<TestState, TestAction>({
            reduce,
            clone: s => ({ ...s }),
            getActionSeq: s => s.actionSeq
        });
        sync.reset({ phase: 'playing', tick: 0, actionSeq: 0, heading: 0 });

        const samples: Array<{ gapMs: number; workMs: number; overdueMs: number; tickMs: number }> = [];
        const session = createLocalTickSession({
            sync,
            createTickAction: () => ({ type: 'tickFrame' }),
            isFinished: s => s.phase === 'finished',
            onFinished: () => undefined,
            tickMs: 50,
            onTickTiming: sample => samples.push(sample)
        });
        session.start();
        vi.advanceTimersByTime(50);
        vi.advanceTimersByTime(50);

        expect(samples.length).toBeGreaterThanOrEqual(2);
        expect(samples[0]!.tickMs).toBe(50);
        expect(samples[0]!.workMs).toBeGreaterThanOrEqual(0);
        expect(samples[1]!.gapMs).toBeGreaterThanOrEqual(50);
        session.destroy();
    });
});
