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

/** Minimal “heading affects next tick” physics — same timing hazard as Snake turns. */
type MotionState = { actionSeq: number; phase: string; tick: number; heading: number; x: number };
type MotionAction =
    | { type: 'tickFrame' }
    | { type: 'turn'; delta: number; atTick?: number };

function reduceMotion(state: MotionState, action: MotionAction): void {
    if (action.type === 'tickFrame') {
        state.x += state.heading;
        state.tick += 1;
        return;
    }
    if (action.type === 'turn') {
        state.heading += action.delta;
        state.actionSeq += 1;
    }
}

describe('clientDrive late-apply vs action-log replay', () => {
    it('diverges when a turn is applied after ticks that should have used the new heading', () => {
        const turnAt = 2;
        const targetTick = 5;
        const base: MotionState = {
            actionSeq: 0,
            phase: 'playing',
            tick: 0,
            heading: 1,
            x: 0
        };
        const actions = [
            { atTick: turnAt, action: stampAtTick({ type: 'turn' as const, delta: 10 }, turnAt) }
        ];

        const { live: server } = rebuildClientDriveLive({
            baseState: base,
            actions,
            targetTick,
            cloneState: s => ({ ...s }),
            getSimTick: s => s.tick,
            reduce: reduceMotion,
            createTickAction: () => ({ type: 'tickFrame' })
        });

        // Client Case 1 (buggy): simulate past the stamped tick, then late-apply the turn.
        const client: MotionState = { ...base };
        while (client.tick < targetTick) {
            reduceMotion(client, { type: 'tickFrame' });
        }
        reduceMotion(client, { type: 'turn', delta: 10, atTick: turnAt });

        expect(client.tick).toBe(server.tick);
        expect(client.heading).toBe(server.heading);
        expect(client.x).not.toBe(server.x);
        expect(server.x).toBe(1 + 1 + 11 + 11 + 11); // ticks 0..1 heading 1; turn at 2; then 3 ticks at 11
        expect(client.x).toBe(1 + 1 + 1 + 1 + 1); // all five ticks used heading 1
    });
});
