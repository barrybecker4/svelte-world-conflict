import { describe, expect, it } from 'vitest';
import { createInitialState } from '../state';
import { setWallPresent } from '../wallGeometry';
import type { BarricadeState, Wall } from '../types';
import { createSearchContext, makeFullMove, makePawnStep, unmakeFullMove, unmakePawnStep } from './scratch';
import {
    computeZobrist,
    xorPawn,
    xorPhase,
    xorSide,
    xorWallEdges,
    xorWinner
} from './zobrist';

function cloneKeyState(state: BarricadeState): BarricadeState {
    return {
        pawns: [
            [{ ...state.pawns[0][0] }, { ...state.pawns[0][1] }],
            [{ ...state.pawns[1][0] }, { ...state.pawns[1][1] }]
        ],
        east: state.east.map(row => row.slice()),
        south: state.south.map(row => row.slice()),
        walls: state.walls.map(wall => ({ ...wall })),
        currentPlayer: state.currentPlayer,
        phase: state.phase,
        winner: state.winner
    };
}

describe('zobrist', () => {
    it('is stable for the same position', () => {
        const state = createInitialState();
        expect(computeZobrist(state)).toBe(computeZobrist(cloneKeyState(state)));
    });

    it('changes when side to move changes', () => {
        const a = createInitialState();
        const b = cloneKeyState(a);
        b.currentPlayer = 1;
        expect(computeZobrist(a)).not.toBe(computeZobrist(b));
        expect(xorSide(computeZobrist(a))).toBe(computeZobrist(b));
    });

    it('changes when phase changes', () => {
        const a = createInitialState();
        const b = cloneKeyState(a);
        b.phase = 'wall';
        expect(computeZobrist(a)).not.toBe(computeZobrist(b));
        expect(xorPhase(xorPhase(computeZobrist(a), 'pawn'), 'wall')).toBe(computeZobrist(b));
    });

    it('changes when winner is set', () => {
        const a = createInitialState();
        const b = cloneKeyState(a);
        b.winner = 0;
        b.phase = 'done';
        expect(computeZobrist(a)).not.toBe(computeZobrist(b));
    });

    it('changes when a pawn moves', () => {
        const a = createInitialState();
        const b = cloneKeyState(a);
        const from = b.pawns[0][0];
        const to = { r: from.r - 1, c: from.c };
        b.pawns[0][0] = to;
        expect(computeZobrist(a)).not.toBe(computeZobrist(b));
        let key = computeZobrist(a);
        key = xorPawn(key, 0, from.r, from.c);
        key = xorPawn(key, 0, to.r, to.c);
        expect(key).toBe(computeZobrist(b));
    });

    it('changes when a wall edge is set', () => {
        const a = createInitialState();
        const wall: Wall = { orientation: 'horizontal', r: 6, c: 3 };
        const b = cloneKeyState(a);
        setWallPresent(b, wall, true);
        b.walls.push(wall);
        expect(computeZobrist(a)).not.toBe(computeZobrist(b));
        expect(xorWallEdges(computeZobrist(a), wall)).toBe(computeZobrist(b));
    });

    it('treats wall-list order as irrelevant because keys follow edges', () => {
        const wallA: Wall = { orientation: 'horizontal', r: 6, c: 3 };
        const wallB: Wall = { orientation: 'vertical', r: 7, c: 5 };
        const first = createInitialState();
        setWallPresent(first, wallA, true);
        setWallPresent(first, wallB, true);
        first.walls = [wallA, wallB];
        const second = createInitialState();
        setWallPresent(second, wallB, true);
        setWallPresent(second, wallA, true);
        second.walls = [wallB, wallA];
        expect(computeZobrist(first)).toBe(computeZobrist(second));
    });

    it('xor helpers are involutions', () => {
        const state = createInitialState();
        const key = computeZobrist(state);
        const wall: Wall = { orientation: 'vertical', r: 4, c: 2 };
        expect(xorSide(xorSide(key))).toBe(key);
        expect(xorPhase(xorPhase(key, 'pawn'), 'pawn')).toBe(key);
        expect(xorWinner(xorWinner(key, null), null)).toBe(key);
        expect(xorWallEdges(xorWallEdges(key, wall), wall)).toBe(key);
        expect(xorPawn(xorPawn(key, 0, 10, 3), 0, 10, 3)).toBe(key);
    });

    it('scratch make/unmake keeps the incremental key aligned with a full recompute', () => {
        const state = createInitialState();
        const ctx = createSearchContext(state);
        expect(ctx.key).toBe(computeZobrist(ctx.state));

        const step = makePawnStep(ctx, { r: 10, c: 3 }, { r: 9, c: 3 });
        expect(ctx.key).toBe(computeZobrist(ctx.state));
        unmakePawnStep(ctx, step);
        expect(ctx.key).toBe(computeZobrist(state));

        const full = makeFullMove(ctx, {
            from: { r: 10, c: 3 },
            to: { r: 9, c: 3 },
            wall: { orientation: 'horizontal', r: 9, c: 3 }
        });
        expect(ctx.key).toBe(computeZobrist(ctx.state));
        unmakeFullMove(ctx, full);
        expect(ctx.key).toBe(computeZobrist(state));
        expect(ctx.state).toEqual(state);
    });

    it('distinguishes several unrelated feature flips from the initial key', () => {
        const base = computeZobrist(createInitialState());
        const keys = new Set<bigint>([base]);

        const side = createInitialState();
        side.currentPlayer = 1;
        keys.add(computeZobrist(side));

        const phase = createInitialState();
        phase.phase = 'wall';
        keys.add(computeZobrist(phase));

        const winner = createInitialState();
        winner.winner = 1;
        winner.phase = 'done';
        keys.add(computeZobrist(winner));

        const pawn = createInitialState();
        pawn.pawns[1][0] = { r: 4, c: 3 };
        keys.add(computeZobrist(pawn));

        const wall = createInitialState();
        setWallPresent(wall, { orientation: 'horizontal', r: 5, c: 4 }, true);
        keys.add(computeZobrist(wall));

        expect(keys.size).toBe(6);
    });
});
