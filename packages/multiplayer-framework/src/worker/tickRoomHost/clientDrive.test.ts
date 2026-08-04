import { describe, expect, it } from 'vitest';
import {
    catchUpClientDriveState,
    rebuildClientDriveLive,
    stampAtTick
} from './clientDrive';

type State = { actionSeq: number; phase: string; tick: number; score: number };
type Action =
    | { type: 'tickFrame' }
    | { type: 'bump'; atTick?: number }
    | { type: 'finish'; atTick?: number };

function reduce(state: State, action: Action): void {
    if (action.type === 'tickFrame') {
        state.tick += 1;
        return;
    }
    if (action.type === 'bump') {
        state.score += 1;
        state.actionSeq += 1;
        return;
    }
    if (action.type === 'finish') {
        state.phase = 'finished';
        state.actionSeq += 1;
    }
}

describe('clientDrive catch-up', () => {
    it('applies actions atTick before tickFrames', () => {
        const live: State = { actionSeq: 0, phase: 'playing', tick: 0, score: 0 };
        const actions = [
            { atTick: 0, action: stampAtTick({ type: 'bump' as const }, 0) },
            { atTick: 2, action: stampAtTick({ type: 'bump' as const }, 2) }
        ];
        const cursor = { value: 0 };
        catchUpClientDriveState({
            live,
            actions,
            actionCursor: cursor,
            targetTick: 3,
            getSimTick: s => s.tick,
            reduce,
            createTickAction: () => ({ type: 'tickFrame' })
        });
        expect(live.tick).toBe(3);
        expect(live.score).toBe(2);
        expect(cursor.value).toBe(2);
    });

    it('rebuilds from base and stops on finished', () => {
        const base: State = { actionSeq: 0, phase: 'playing', tick: 0, score: 0 };
        const { live } = rebuildClientDriveLive({
            baseState: base,
            actions: [{ atTick: 1, action: stampAtTick({ type: 'finish' as const }, 1) }],
            targetTick: 10,
            cloneState: s => ({ ...s }),
            getSimTick: s => s.tick,
            reduce,
            createTickAction: () => ({ type: 'tickFrame' })
        });
        expect(live.phase).toBe('finished');
        expect(live.tick).toBe(1);
    });
});
