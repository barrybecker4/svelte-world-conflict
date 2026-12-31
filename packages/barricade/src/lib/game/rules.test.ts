import { describe, expect, it } from 'vitest';
import { chooseAiMove } from './ai';
import { aiSearchTimeoutMs } from './ai/testLimits';
import { sealExcept } from './ai/goldenFixtures';
import {
    applyFullMove,
    applyPawnMove,
    applyWall,
    createInitialState,
    aimableWallSlots,
    hasLegalWall,
    wallIssueMessage,
    isLegalFullMove,
    legalPawnDestinations,
    pathPairCount,
    skipWall,
    wallIssue
} from './rules';

function hasCell(cells: { r: number; c: number }[], r: number, c: number): boolean {
    return cells.some(cell => cell.r === r && cell.c === c);
}

describe('pawn moves', () => {
    it('allows one-square, two-square, and diagonal steps from a home pawn', () => {
        const state = createInitialState();
        const dests = legalPawnDestinations(state, { r: 10, c: 3 });
        expect(hasCell(dests, 9, 3)).toBe(true);
        expect(hasCell(dests, 8, 3)).toBe(true);
        expect(hasCell(dests, 9, 4)).toBe(true);
        expect(hasCell(dests, 9, 2)).toBe(true);
    });

    it('rejects a two-square step when the far edge is blocked and still allows one square', () => {
        const state = createInitialState();
        state.south[8][3] = true;
        const dests = legalPawnDestinations(state, { r: 10, c: 3 });
        expect(hasCell(dests, 9, 3)).toBe(true);
        expect(hasCell(dests, 8, 3)).toBe(false);
    });

    it('allows a diagonal when one elbow is open and rejects it when both are closed', () => {
        const oneElbow = createInitialState();
        oneElbow.south[9][3] = true;
        expect(hasCell(legalPawnDestinations(oneElbow, { r: 10, c: 3 }), 9, 4)).toBe(true);

        const both = createInitialState();
        both.south[9][3] = true;
        both.east[10][3] = true;
        expect(hasCell(legalPawnDestinations(both, { r: 10, c: 3 }), 9, 4)).toBe(false);
    });

    it('wins on an opponent home and skips the wall', () => {
        const state = createInitialState();
        state.pawns[0][0] = { r: 4, c: 3 };
        const next = applyPawnMove(state, { r: 4, c: 3 }, { r: 3, c: 3 });
        expect(next.winner).toBe(0);
        expect(next.phase).toBe('done');
    });

    it('lists and wins on an occupied opponent home (defender still on that home)', () => {
        const state = createInitialState();
        // Seat 1 remains on home (3,3); seat 0 steps onto it from (4,3).
        state.pawns[0][0] = { r: 4, c: 3 };
        expect(hasCell(legalPawnDestinations(state, { r: 4, c: 3 }), 3, 3)).toBe(true);
        const next = applyPawnMove(state, { r: 4, c: 3 }, { r: 3, c: 3 });
        expect(next.winner).toBe(0);
        expect(next.phase).toBe('done');
        expect(next.pawns[0][0]).toEqual({ r: 3, c: 3 });
        expect(next.pawns[1][0]).toEqual({ r: 3, c: 3 });
    });

    it('ends the turn when every wall slot is blocked', () => {
        const state = sealExcept({ r: 9, c: 3 });
        expect(hasLegalWall(state)).toBe(false);
        const next = applyPawnMove(state, { r: 10, c: 3 }, { r: 9, c: 3 });
        expect(next.winner).toBeNull();
        expect(next.phase).toBe('pawn');
        expect(next.currentPlayer).toBe(1);
        expect(next.walls).toHaveLength(0);
    });

    it('still wins on the opponent home when no wall can be placed', () => {
        const state = sealExcept({ r: 3, c: 3 });
        state.pawns[0][0] = { r: 4, c: 3 };
        expect(hasLegalWall(state)).toBe(false);
        const next = applyPawnMove(state, { r: 4, c: 3 }, { r: 3, c: 3 });
        expect(next.winner).toBe(0);
        expect(next.phase).toBe('done');
    });
});

describe('walls', () => {
    it('rejects an overlapping wall', () => {
        let state = createInitialState();
        state = applyPawnMove(state, { r: 10, c: 3 }, { r: 9, c: 3 });
        const wall = { orientation: 'vertical' as const, r: 0, c: 0 };
        state = applyWall(state, wall);
        expect(wallIssue(state, wall)).toBe('overlap');
    });

    it('records the seat that placed a wall', () => {
        let state = createInitialState();
        state = applyPawnMove(state, { r: 10, c: 3 }, { r: 9, c: 3 });
        expect(state.currentPlayer).toBe(0);
        state = applyWall(state, { orientation: 'vertical', r: 1, c: 1 });
        expect(state.walls[0]?.placedBy).toBe(0);
    });

    it('rejects a wall that crosses an existing wall', () => {
        let state = createInitialState();
        state = applyPawnMove(state, { r: 10, c: 3 }, { r: 9, c: 3 });
        state = applyWall(state, { orientation: 'horizontal', r: 0, c: 0 });
        state = applyPawnMove(state, { r: 3, c: 3 }, { r: 4, c: 3 });
        expect(wallIssue(state, { orientation: 'vertical', r: 0, c: 0 })).toBe('cross');
    });

    it('rejects a wall that drops a side below four pawn-home paths', () => {
        const state = createInitialState();
        state.east[10][2] = true;
        state.south[10][3] = true;
        state.east[10][3] = true;
        expect(pathPairCount(state, 0)).toBe(4);
        expect(pathPairCount(state, 1)).toBe(4);
        const wall = { orientation: 'horizontal' as const, r: 9, c: 3 };
        expect(wallIssue(state, wall)).toBe('paths');
    });

    it('includes 4-path violations in aimable slots but not overlapping walls', () => {
        let state = applyPawnMove(createInitialState(), { r: 10, c: 3 }, { r: 9, c: 3 });
        state.east[10][2] = true;
        state.south[10][3] = true;
        state.east[10][3] = true;
        const blocked = { orientation: 'horizontal' as const, r: 9, c: 3 };
        expect(wallIssue(state, blocked)).toBe('paths');
        expect(aimableWallSlots(state).some(w => w.orientation === blocked.orientation && w.r === blocked.r && w.c === blocked.c)).toBe(
            true
        );
        state = applyWall(state, { orientation: 'horizontal', r: 0, c: 0 });
        expect(aimableWallSlots(state).some(w => w.orientation === 'horizontal' && w.r === 0 && w.c === 0)).toBe(false);
    });

    it('maps path violations to a player-facing message', () => {
        expect(wallIssueMessage('paths')).toMatch(/path to home/i);
    });
});

describe('skip wall', () => {
    it('ends the turn without placing a wall', () => {
        let state = applyPawnMove(createInitialState(), { r: 10, c: 3 }, { r: 9, c: 3 });
        expect(state.phase).toBe('wall');
        state = skipWall(state);
        expect(state.phase).toBe('pawn');
        expect(state.currentPlayer).toBe(1);
        expect(state.walls).toHaveLength(0);
    });
});

describe('ai', () => {
    it(
        'returns a legal move at depth 2',
        () => {
            const state = createInitialState();
            const move = chooseAiMove(state, 2);
            expect(isLegalFullMove(state, move)).toBe(true);
        },
        aiSearchTimeoutMs(2)
    );

    it('does not attach a wall when none can be placed', () => {
        const state = sealExcept({ r: 9, c: 3 });
        const move = chooseAiMove(state, 1);
        expect(move.wall).toBeNull();
        expect(isLegalFullMove(state, move)).toBe(true);
        const next = applyFullMove(state, move);
        expect(next.phase).toBe('pawn');
        expect(next.currentPlayer).toBe(1);
        expect(next.winner).toBeNull();
    });
});
