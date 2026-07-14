import { describe, expect, it, vi } from 'vitest';
import { ActionSyncClient, createActionSyncClient } from './actionSyncClient';

interface TestState {
    actionSeq: number;
    value: number;
}

type TestAction = { type: 'inc'; by: number } | { type: 'set'; value: number };

function reduce(state: TestState, action: TestAction): void {
    if (action.type === 'inc') {
        state.value += action.by;
    } else {
        state.value = action.value;
    }
    state.actionSeq += 1;
}

describe('ActionSyncClient', () => {
    it('createActionSyncClient returns an ActionSyncClient', () => {
        const client = createActionSyncClient<TestState, TestAction>({ reduce });
        expect(client).toBeInstanceOf(ActionSyncClient);
    });

    it('reset clones initial state and notifies', () => {
        const client = createActionSyncClient<TestState, TestAction>({ reduce });
        const initial = { actionSeq: 0, value: 1 };
        const onChange = vi.fn();
        client.onStateChange(onChange);

        client.reset(initial);

        expect(onChange).toHaveBeenCalledOnce();
        expect(onChange.mock.calls[0]![0]).not.toBe(initial);
        expect(client.getSnapshot().localSeq).toBe(0);
    });

    it('applyAction advances seq and returns ok', () => {
        const client = createActionSyncClient<TestState, TestAction>({ reduce, prevMode: 'clone' });
        client.reset({ actionSeq: 0, value: 0 });

        const result = client.applyAction(1, { type: 'inc', by: 3 });

        expect(result).toBe('ok');
        expect(client.getSnapshot().state?.value).toBe(3);
        expect(client.getSnapshot().localSeq).toBe(1);
    });

    it('applyAction returns duplicate for equal seq when reportStale is false', () => {
        const client = createActionSyncClient<TestState, TestAction>({ reduce });
        client.reset({ actionSeq: 0, value: 0 });
        client.applyAction(1, { type: 'inc', by: 1 });

        expect(client.applyAction(1, { type: 'inc', by: 1 })).toBe('duplicate');
        expect(client.applyAction(0, { type: 'inc', by: 1 })).toBe('duplicate');
    });

    it('applyAction returns stale for older seq when reportStale is true', () => {
        const client = createActionSyncClient<TestState, TestAction>({ reduce, reportStale: true });
        client.reset({ actionSeq: 0, value: 0 });
        client.applyAction(1, { type: 'inc', by: 1 });
        client.applyAction(2, { type: 'inc', by: 1 });

        expect(client.applyAction(1, { type: 'inc', by: 1 })).toBe('stale');
        expect(client.applyAction(2, { type: 'inc', by: 1 })).toBe('duplicate');
    });

    it('applyAction returns gap when seq skips', () => {
        const client = createActionSyncClient<TestState, TestAction>({ reduce });
        client.reset({ actionSeq: 0, value: 0 });

        expect(client.applyAction(2, { type: 'inc', by: 1 })).toBe('gap');
    });

    it('applyAction returns no_state before reset', () => {
        const client = createActionSyncClient<TestState, TestAction>({ reduce });
        expect(client.applyAction(1, { type: 'inc', by: 1 })).toBe('no_state');
    });

    it('prevMode reference passes uncloned previous state object', () => {
        const client = createActionSyncClient<TestState, TestAction>({ reduce, prevMode: 'reference' });
        client.reset({ actionSeq: 0, value: 0 });
        const before = client.getSnapshot().state!;
        const onChange = vi.fn();
        client.onStateChange(onChange);

        client.applyAction(1, { type: 'inc', by: 5 });

        expect(onChange.mock.calls[0]![1]).toBe(before);
        expect(onChange.mock.calls[0]![1]!.value).toBe(0);
        expect(onChange.mock.calls[0]![0].value).toBe(5);
    });

    it('afterCloneSnapshot runs on snapshot apply', () => {
        const client = createActionSyncClient<TestState, TestAction>({
            reduce,
            afterCloneSnapshot: state => {
                state.value += 100;
            }
        });
        client.applySnapshot({ actionSeq: 3, value: 1 }, 3);

        expect(client.getSnapshot().state?.value).toBe(101);
        expect(client.getSnapshot().localSeq).toBe(3);
    });

    it('onDuplicate can mutate and notify', () => {
        const client = createActionSyncClient<TestState, TestAction>({
            reduce,
            reportStale: true,
            onDuplicate: ({ action, seq, state, localSeq, notify }) => {
                if (state && action.type === 'set') {
                    state.value = action.value;
                    notify(state, null, action);
                }
                return seq < localSeq ? 'stale' : 'duplicate';
            }
        });
        client.reset({ actionSeq: 0, value: 0 });
        client.applyAction(1, { type: 'inc', by: 1 });

        const result = client.applyAction(1, { type: 'set', value: 99 });
        expect(result).toBe('duplicate');
        expect(client.getSnapshot().state?.value).toBe(99);
    });

    it('resyncFromRoom applies authoritative snapshot', async () => {
        const client = createActionSyncClient<TestState, TestAction>({ reduce });
        client.reset({ actionSeq: 0, value: 0 });

        await client.resyncFromRoom(
            async () => ({ gameState: { actionSeq: 7, value: 42 }, actionSeq: 7 }),
            'g1'
        );

        expect(client.getSnapshot().localSeq).toBe(7);
        expect(client.getSnapshot().state?.value).toBe(42);
    });
});
