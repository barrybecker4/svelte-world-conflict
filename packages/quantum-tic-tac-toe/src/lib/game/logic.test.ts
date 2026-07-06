import { describe, it, expect } from 'vitest';
import {
    createInitialState,
    emptyCell,
    applySpookyMove,
    applyCollapseChoice,
    activeMoveEndpoints,
    propagateFullCollapse,
    findCycleClosingNewEdge,
    collapseCycleMoveIds,
    listLoopClosingSecondCells,
    playerForMoveId,
    getWinningLineClassical,
    listLegalSpookyMoves,
    listLegalCollapseChoices,
    IllegalSpookyMoveError,
    resolveStalemateWhenNoLegalSpooky
} from './logic';
import type { CellState, QuantumTTTState } from './types';

function freshCells(): CellState[] {
    return Array.from({ length: 9 }, () => ({ classical: null, spooky: [] }));
}

/** Reconstructed board where closing (2,7) completes a graph cycle but no collapse branch exists. */
function screenshotBlockedCycleBoard(): QuantumTTTState {
    const cells = freshCells();
    cells[0].classical = { player: 'O', moveId: 4 };
    cells[1].classical = { player: 'X', moveId: 7 };
    cells[1].spooky.push({ player: 'O', moveId: 8 }, { player: 'X', moveId: 9 });
    cells[2].spooky.push({ player: 'X', moveId: 9 });
    cells[3].classical = { player: 'O', moveId: 10 };
    cells[3].spooky.push({ player: 'O', moveId: 6 });
    cells[4].classical = { player: 'X', moveId: 5 };
    cells[4].spooky.push({ player: 'X', moveId: 1 });
    cells[5].spooky.push({ player: 'X', moveId: 1 }, { player: 'O', moveId: 6 });
    cells[6].classical = { player: 'X', moveId: 3 };
    cells[7].spooky.push({ player: 'O', moveId: 8 });
    cells[8].classical = { player: 'O', moveId: 2 };
    return {
        gameId: 'blocked-cycle',
        cells,
        nextMoveId: 11,
        currentPlayer: 0,
        phase: 'playing',
        winner: null,
        outcomeDetail: null
    };
}

/** Minimal triangle on cells 1–2–3 with a locked hub on 1 that makes every collapse branch contradictory. */
function hubLockedTriangleIllegalClose(): QuantumTTTState {
    const cells = freshCells();
    cells[1].classical = { player: 'X', moveId: 99 };
    cells[1].spooky.push({ player: 'X', moveId: 1 }, { player: 'O', moveId: 2 });
    cells[2].spooky.push({ player: 'X', moveId: 1 });
    cells[3].spooky.push({ player: 'O', moveId: 2 });
    return {
        gameId: 'hub-lock-tri',
        cells,
        nextMoveId: 3,
        currentPlayer: 0,
        phase: 'playing',
        winner: null,
        outcomeDetail: null
    };
}

describe('quantum tic-tac-toe logic', () => {
    describe('createInitialState / emptyCell', () => {
        it('starts with nine empty cells and X to move', () => {
            const s = createInitialState('g1');
            expect(s.gameId).toBe('g1');
            expect(s.cells).toHaveLength(9);
            expect(s.cells.every(c => c.classical === null && c.spooky.length === 0)).toBe(true);
            expect(s.nextMoveId).toBe(1);
            expect(s.currentPlayer).toBe(0);
            expect(s.phase).toBe('playing');
            expect(s.winner).toBeNull();
        });

        it('emptyCell matches a cleared cell shape', () => {
            expect(emptyCell()).toEqual({ classical: null, spooky: [] });
        });
    });

    describe('activeMoveEndpoints', () => {
        it('maps each move id to sorted endpoints', () => {
            const cells = freshCells();
            cells[2].spooky.push({ player: 'X', moveId: 1 });
            cells[7].spooky.push({ player: 'X', moveId: 1 });
            expect(activeMoveEndpoints(cells).get(1)).toEqual([2, 7]);
        });

        it('throws when a move id appears on fewer than two cells', () => {
            const cells = freshCells();
            cells[0].spooky.push({ player: 'X', moveId: 9 });
            cells[1].spooky.push({ player: 'X', moveId: 9 });
            cells[2].spooky.push({ player: 'X', moveId: 9 });
            expect(() => activeMoveEndpoints(cells)).toThrow(/expected 2 cells, got 3/);
        });

        it('accepts a move pinned to one cell after its locked partner was cleared', () => {
            const cells = freshCells();
            cells[8].classical = { player: 'X', moveId: 3 };
            cells[6].spooky.push({ player: 'O', moveId: 2 });
            expect(activeMoveEndpoints(cells).get(2)).toEqual([6, 6]);
        });

        it('throws when a move id appears on more than two cells', () => {
            const cells = freshCells();
            for (const i of [0, 1, 2]) {
                cells[i].spooky.push({ player: 'X', moveId: 1 });
            }
            expect(() => activeMoveEndpoints(cells)).toThrow(/Invalid spooky move 1/);
        });
    });

    describe('playerForMoveId', () => {
        it('reads player from spooky marks', () => {
            const cells = freshCells();
            cells[0].spooky.push({ player: 'O', moveId: 3 });
            cells[8].spooky.push({ player: 'O', moveId: 3 });
            expect(playerForMoveId(cells, 3)).toBe('O');
        });

        it('reads player from classical mark when spookies were cleared', () => {
            const cells = freshCells();
            cells[4].classical = { player: 'X', moveId: 7 };
            expect(playerForMoveId(cells, 7)).toBe('X');
        });

        it('throws when move id is absent', () => {
            expect(() => playerForMoveId(freshCells(), 999)).toThrow(/Move 999 not found/);
        });
    });

    describe('getWinningLineClassical', () => {
        it('returns top row when three matching classical marks align', () => {
            const cells = freshCells();
            cells[0].classical = { player: 'X', moveId: 1 };
            cells[1].classical = { player: 'X', moveId: 2 };
            cells[2].classical = { player: 'X', moveId: 3 };
            expect(getWinningLineClassical(cells)).toEqual([0, 1, 2]);
        });

        it('returns null when opponents share a line', () => {
            const cells = freshCells();
            cells[0].classical = { player: 'X', moveId: 1 };
            cells[1].classical = { player: 'O', moveId: 2 };
            cells[2].classical = { player: 'X', moveId: 3 };
            expect(getWinningLineClassical(cells)).toBeNull();
        });

        it('returns null on an empty board', () => {
            expect(getWinningLineClassical(freshCells())).toBeNull();
        });

        it('detects a diagonal classical win', () => {
            const cells = freshCells();
            cells[0].classical = { player: 'O', moveId: 1 };
            cells[4].classical = { player: 'O', moveId: 2 };
            cells[8].classical = { player: 'O', moveId: 3 };
            expect(getWinningLineClassical(cells)).toEqual([0, 4, 8]);
        });
    });

    describe('listLegalSpookyMoves / listLegalCollapseChoices', () => {
        it('lists 36 legal pairs on an empty opening board', () => {
            const s = createInitialState('empty-open');
            const moves = listLegalSpookyMoves(s);
            expect(moves.length).toBe(36);
            for (const [a, b] of moves) {
                expect(() => applySpookyMove(s, a, b)).not.toThrow();
            }
        });

        it('returns no spooky moves when the game is completed', () => {
            let s = createInitialState('done');
            s = { ...s, phase: 'completed', winner: 0 };
            expect(listLegalSpookyMoves(s)).toEqual([]);
        });

        it('lists collapse indices that match collapseOptions', () => {
            let s = createInitialState('tri');
            s = applySpookyMove(s, 0, 8);
            s = applySpookyMove(s, 0, 4);
            s = applySpookyMove(s, 8, 4);
            const opts = listLegalCollapseChoices(s);
            expect(new Set(opts)).toEqual(new Set([0, 1]));
        });
    });

    describe('applySpookyMove (no loop)', () => {
        it('places a linked pair and hands turn to opponent when no loop', () => {
            let s = createInitialState('test');
            s = applySpookyMove(s, 0, 8);
            expect(s.phase).toBe('playing');
            expect(s.currentPlayer).toBe(1);
            expect(s.nextMoveId).toBe(2);
            expect(activeMoveEndpoints(s.cells).get(1)).toEqual([0, 8]);
        });

        it('completes game when a classical line already exists after placement', () => {
            let s = createInitialState('win');
            s.cells[0].classical = { player: 'X', moveId: 10 };
            s.cells[1].classical = { player: 'X', moveId: 11 };
            s.cells[2].classical = { player: 'X', moveId: 12 };
            s.currentPlayer = 0;
            s.nextMoveId = 20;
            s = applySpookyMove(s, 6, 7);
            expect(s.phase).toBe('completed');
            expect(s.winner).toBe(0);
            expect(s.outcomeDetail?.kind).toBe('single');
        });

        it('rejects invalid cell range', () => {
            const s = createInitialState('x');
            expect(() => applySpookyMove(s, -1, 3)).toThrow(/Invalid cells/);
            expect(() => applySpookyMove(s, 0, 9)).toThrow(/Invalid cells/);
        });

        it('rejects identical endpoints', () => {
            expect(() => applySpookyMove(createInitialState('x'), 4, 4)).toThrow(/Invalid cells/);
        });

        it('rejects duplicate linked pair on the same two squares for the same player', () => {
            let s = createInitialState('dupe-pair');
            s = applySpookyMove(s, 0, 8); // X
            s = applySpookyMove(s, 1, 7); // O
            expect(() => applySpookyMove(s, 0, 8)).toThrow(/duplicate linked pair/i); // X repeats same pair
        });

        it('rejects placement when not in playing phase', () => {
            let s = createInitialState('x');
            s = applySpookyMove(s, 0, 8);
            s = applySpookyMove(s, 0, 4);
            s = applySpookyMove(s, 8, 4);
            expect(s.phase).toBe('collapse_choice');
            expect(() => applySpookyMove(s, 1, 2)).toThrow(/Not in playing phase/);
        });

        it('rejects placement when phase is completed before checking winner', () => {
            const s = createInitialState('x');
            s.phase = 'completed';
            s.winner = null;
            expect(() => applySpookyMove(s, 0, 1)).toThrow(/Not in playing phase/);
        });

        it('rejects placement when winner is set (still in playing records)', () => {
            const s = createInitialState('x');
            s.cells[0].classical = { player: 'X', moveId: 1 };
            s.cells[1].classical = { player: 'X', moveId: 2 };
            s.cells[2].classical = { player: 'X', moveId: 3 };
            s.winner = 0;
            s.phase = 'playing';
            expect(() => applySpookyMove(s, 6, 7)).toThrow(/Game already finished/);
        });
    });

    describe('forced collapse when only two classical-open cells', () => {
        function lockAllButSixSeven(): CellState[] {
            const cells = freshCells();
            const locks: Array<{ i: number; mark: 'X' | 'O'; mid: number }> = [
                { i: 0, mark: 'X', mid: 90 },
                { i: 1, mark: 'O', mid: 91 },
                { i: 2, mark: 'X', mid: 92 },
                { i: 3, mark: 'O', mid: 93 },
                { i: 4, mark: 'X', mid: 94 },
                { i: 5, mark: 'O', mid: 95 },
                { i: 8, mark: 'O', mid: 96 }
            ];
            for (const { i, mark, mid } of locks) {
                cells[i].classical = { player: mark, moveId: mid };
            }
            return cells;
        }

        it('first spooky link between the two open squares stays in playing', () => {
            const cells = lockAllButSixSeven();
            const s0: QuantumTTTState = {
                gameId: 't',
                cells,
                nextMoveId: 1,
                currentPlayer: 0,
                phase: 'playing',
                winner: null,
                outcomeDetail: null
            };
            const s1 = applySpookyMove(s0, 6, 7);
            expect(s1.phase).toBe('playing');
            expect(activeMoveEndpoints(s1.cells).get(1)).toEqual([6, 7]);
        });

        it('second parallel link between the only two open squares forces collapse', () => {
            const cells = lockAllButSixSeven();
            cells[6].spooky.push({ player: 'X', moveId: 1 });
            cells[7].spooky.push({ player: 'X', moveId: 1 });
            const s0: QuantumTTTState = {
                gameId: 't',
                cells,
                nextMoveId: 2,
                currentPlayer: 1,
                phase: 'playing',
                winner: null,
                outcomeDetail: null
            };
            const s1 = applySpookyMove(s0, 6, 7);
            expect(s1.phase).toBe('collapse_choice');
            expect(s1.triggerMoveId).toBe(2);
            expect(s1.collapsePendingCycleMoveIds).toEqual([1, 2]);
            expect(new Set(collapseCycleMoveIds(s1)!)).toEqual(new Set([1, 2]));
        });

        it('drops older stacked parallels on the last open pair so collapse stays a 2-edge cycle', () => {
            const cells = lockAllButSixSeven();
            cells[6].spooky.push({ player: 'X', moveId: 1 }, { player: 'X', moveId: 2 });
            cells[7].spooky.push({ player: 'X', moveId: 1 }, { player: 'X', moveId: 2 });
            const s0: QuantumTTTState = {
                gameId: 't',
                cells,
                nextMoveId: 3,
                currentPlayer: 1,
                phase: 'playing',
                winner: null,
                outcomeDetail: null
            };
            const s1 = applySpookyMove(s0, 6, 7);
            expect(s1.phase).toBe('collapse_choice');
            expect(s1.cells[6].spooky.map(s => s.moveId).sort()).toEqual([2, 3]);
            expect(s1.cells[7].spooky.map(s => s.moveId).sort()).toEqual([2, 3]);
            expect(s1.collapsePendingCycleMoveIds).toEqual([2, 3]);
        });

        it('many parallels stacked while three squares were open still forces collapse once only two stay open', () => {
            const cells = freshCells();
            let mid = 100;
            for (let i = 0; i < 9; i++) {
                if (i === 3 || i === 7 || i === 8) continue;
                cells[i].classical = { player: i % 2 === 0 ? 'X' : 'O', moveId: mid++ };
            }
            for (let m = 1; m <= 8; m++) {
                cells[3].spooky.push({ player: 'X', moveId: m });
                cells[7].spooky.push({ player: 'X', moveId: m });
            }
            cells[8].classical = { player: 'X', moveId: mid };
            const s0: QuantumTTTState = {
                gameId: 'triple-open-stack',
                cells,
                nextMoveId: 9,
                currentPlayer: 1,
                phase: 'playing',
                winner: null,
                outcomeDetail: null
            };
            const s1 = applySpookyMove(s0, 3, 7);
            expect(s1.phase).toBe('collapse_choice');
            expect(s1.collapsePendingCycleMoveIds?.length).toBe(2);
        });
    });

    describe('triangle loop and collapse', () => {
        it('enters collapse_choice when third link closes a triangle', () => {
            let s = createInitialState('test');
            s = applySpookyMove(s, 0, 8);
            s = applySpookyMove(s, 0, 4);
            s = applySpookyMove(s, 8, 4);
            expect(s.phase).toBe('collapse_choice');
            expect(s.triggerMoveId).toBe(3);
            expect(s.chooserSlot).toBe(1);
            expect(s.collapseOptions).toHaveLength(2);
            expect(s.cycleCreatorSlot).toBe(0);
        });

        it('collapseCycleMoveIds lists only the cycle edges (triangle)', () => {
            let s = createInitialState('test');
            s = applySpookyMove(s, 0, 8);
            s = applySpookyMove(s, 0, 4);
            s = applySpookyMove(s, 8, 4);
            expect(new Set(collapseCycleMoveIds(s)!)).toEqual(new Set([1, 2, 3]));
        });

        it('collapseCycleMoveIds is null outside collapse_choice', () => {
            expect(collapseCycleMoveIds(createInitialState('x'))).toBeNull();
        });

        it('collapseCycleMoveIds omits branch links not on the cycle', () => {
            let s = createInitialState('branch');
            s = applySpookyMove(s, 0, 8);
            s = applySpookyMove(s, 0, 4);
            s = applySpookyMove(s, 1, 7);
            s = applySpookyMove(s, 8, 4);
            expect(s.phase).toBe('collapse_choice');
            expect(new Set(collapseCycleMoveIds(s)!)).toEqual(new Set([1, 2, 4]));
        });

        it('propagateFullCollapse resolves triangle starting from branch move', () => {
            let s = createInitialState('test');
            s = applySpookyMove(s, 0, 8);
            s = applySpookyMove(s, 0, 4);
            s = applySpookyMove(s, 8, 4);
            expect(s.phase).toBe('collapse_choice');
            const a = propagateFullCollapse(s.cells, 1, 0);
            const b = propagateFullCollapse(s.cells, 1, 8);
            expect(a).not.toBeNull();
            expect(b).not.toBeNull();
            expect(a!.cells.every(c => c.spooky.length === 0)).toBe(true);
            expect(b!.cells.every(c => c.spooky.length === 0)).toBe(true);
            expect(JSON.stringify(a!.cells)).not.toBe(JSON.stringify(b!.cells));
        });

        it('applyCollapseChoice clears spookies in the collapsed component and sets next player', () => {
            let s = createInitialState('test');
            s = applySpookyMove(s, 0, 8);
            s = applySpookyMove(s, 0, 4);
            s = applySpookyMove(s, 8, 4);
            s = applyCollapseChoice(s, 0);
            expect(s.phase).toBe('playing');
            expect(s.cells.every(c => c.spooky.length === 0)).toBe(true);
            expect(s.currentPlayer).toBe(1);
        });

        it('accepts collapse option index 1', () => {
            let s = createInitialState('test');
            s = applySpookyMove(s, 0, 8);
            s = applySpookyMove(s, 0, 4);
            s = applySpookyMove(s, 8, 4);
            const opt0 = s.collapseOptions!.find(o => o.index === 0)!.cellsAfter;
            s = applyCollapseChoice(s, 1);
            expect(s.phase).toBe('playing');
            expect(JSON.stringify(s.cells)).not.toBe(JSON.stringify(opt0));
        });

        it('rejects spooky placement on locked squares after collapse', () => {
            let s = createInitialState('test');
            s = applySpookyMove(s, 0, 8);
            s = applySpookyMove(s, 0, 4);
            s = applySpookyMove(s, 8, 4);
            s = applyCollapseChoice(s, 0);
            expect(() => applySpookyMove(s, 0, 1)).toThrow(/Cannot place on locked squares/);
        });

        it('throws applyCollapseChoice when no collapse pending', () => {
            expect(() => applyCollapseChoice(createInitialState('x'), 0)).toThrow(/No collapse pending/);
        });

        it('throws applyCollapseChoice for an option index not in collapseOptions', () => {
            let s = createInitialState('x');
            s = applySpookyMove(s, 0, 8);
            s = applySpookyMove(s, 0, 4);
            s = applySpookyMove(s, 8, 4);
            expect(() => applyCollapseChoice(s, 2 as 0 | 1)).toThrow(/Invalid collapse option/);
        });
    });

    describe('findCycleClosingNewEdge', () => {
        it('matches triangle edges (path order + closing id)', () => {
            const cells = freshCells();
            cells[0].spooky.push({ player: 'X', moveId: 1 });
            cells[8].spooky.push({ player: 'X', moveId: 1 });
            cells[0].spooky.push({ player: 'O', moveId: 2 });
            cells[4].spooky.push({ player: 'O', moveId: 2 });
            const before = activeMoveEndpoints(cells);
            const c = findCycleClosingNewEdge(before, 3, 8, 4);
            expect(c).not.toBeNull();
            expect(c!.cycleMoveIds).toContain(3);
            expect(c!.vertices[0]).toBe(8);
            expect(c!.vertices[c!.vertices.length - 2]).toBe(4);
            expect(c!.vertices[c!.vertices.length - 1]).toBe(8);
        });

        it('returns null when no alternate path connects the pair', () => {
            const cells = freshCells();
            cells[0].spooky.push({ player: 'X', moveId: 1 });
            cells[8].spooky.push({ player: 'X', moveId: 1 });
            const before = activeMoveEndpoints(cells);
            expect(findCycleClosingNewEdge(before, 2, 0, 8)).toBeNull();
        });

        it('returns null for a second parallel link on the same pair when that is the only connection', () => {
            const cells = freshCells();
            cells[0].spooky.push({ player: 'X', moveId: 1 });
            cells[8].spooky.push({ player: 'X', moveId: 1 });
            const before = activeMoveEndpoints(cells);
            expect(findCycleClosingNewEdge(before, 2, 0, 8)).toBeNull();
        });

        it('detects a four-vertex cycle (square perimeter in cell indices)', () => {
            const cells = freshCells();
            cells[0].spooky.push({ player: 'X', moveId: 1 });
            cells[1].spooky.push({ player: 'X', moveId: 1 });
            cells[1].spooky.push({ player: 'O', moveId: 2 });
            cells[2].spooky.push({ player: 'O', moveId: 2 });
            cells[2].spooky.push({ player: 'X', moveId: 3 });
            cells[3].spooky.push({ player: 'X', moveId: 3 });
            const before = activeMoveEndpoints(cells);
            const c = findCycleClosingNewEdge(before, 4, 3, 0);
            expect(c).not.toBeNull();
            expect(new Set(c!.cycleMoveIds)).toEqual(new Set([1, 2, 3, 4]));
        });

        it('with parallel links on the same cell pair uses a detour path', () => {
            const cells = freshCells();
            cells[0].spooky.push({ player: 'X', moveId: 1 });
            cells[8].spooky.push({ player: 'X', moveId: 1 });
            cells[0].spooky.push({ player: 'X', moveId: 5 });
            cells[8].spooky.push({ player: 'X', moveId: 5 });
            cells[0].spooky.push({ player: 'O', moveId: 2 });
            cells[4].spooky.push({ player: 'O', moveId: 2 });
            cells[4].spooky.push({ player: 'O', moveId: 3 });
            cells[8].spooky.push({ player: 'O', moveId: 3 });
            const before = activeMoveEndpoints(cells);
            const cycle = findCycleClosingNewEdge(before, 6, 0, 8);
            expect(cycle).not.toBeNull();
            expect(cycle!.cycleMoveIds).toEqual([2, 3, 6]);
        });
    });

    describe('listLoopClosingSecondCells', () => {
        it('finds the closing corner of a triangle from either endpoint', () => {
            let s = createInitialState('test');
            s = applySpookyMove(s, 0, 8);
            s = applySpookyMove(s, 0, 4);
            const partners = listLoopClosingSecondCells(s.cells, s.nextMoveId, 8);
            expect(partners).toContain(4);
            expect(listLoopClosingSecondCells(s.cells, s.nextMoveId, 4)).toContain(8);
        });

        it('returns empty list when first cell is locked', () => {
            let s = createInitialState('x');
            s = applySpookyMove(s, 0, 8);
            s = applySpookyMove(s, 0, 4);
            s = applySpookyMove(s, 8, 4);
            s = applyCollapseChoice(s, 0);
            expect(listLoopClosingSecondCells(s.cells, s.nextMoveId, 0)).toEqual([]);
        });

        it('returns empty list for out-of-range first cell', () => {
            expect(listLoopClosingSecondCells(freshCells(), 1, -1)).toEqual([]);
            expect(listLoopClosingSecondCells(freshCells(), 1, 9)).toEqual([]);
        });

        it('returns empty list when endpoints are invalid (orphan spooky)', () => {
            const cells = freshCells();
            cells[3].spooky.push({ player: 'X', moveId: 1 });
            expect(listLoopClosingSecondCells(cells, 2, 0)).toEqual([]);
        });
    });

    describe('propagateFullCollapse with restrictToMoveIds', () => {
        it('leaves spookies outside the restricted set untouched', () => {
            let s = createInitialState('test');
            s = applySpookyMove(s, 0, 8);
            s = applySpookyMove(s, 0, 4);
            s = applySpookyMove(s, 1, 7);
            s = applySpookyMove(s, 8, 4);
            expect(s.phase).toBe('collapse_choice');
            const component = new Set([1, 2, 4]);
            const res = propagateFullCollapse(s.cells, 1, 0, component);
            expect(res).not.toBeNull();
            const spookyOutside = res!.cells.flatMap(c => c.spooky.map(x => x.moveId));
            expect(spookyOutside).toContain(3);
            expect(res!.cells.every(c => c.spooky.every(x => !component.has(x.moveId)))).toBe(true);
        });

        it('still resolves the full board when restriction is omitted', () => {
            let s = createInitialState('test');
            s = applySpookyMove(s, 0, 8);
            s = applySpookyMove(s, 0, 4);
            s = applySpookyMove(s, 8, 4);
            const res = propagateFullCollapse(s.cells, 1, 0);
            expect(res!.cells.every(c => c.spooky.length === 0)).toBe(true);
        });

        it('an incomplete restrict set leaves disconnected spookies outside the set', () => {
            let s = createInitialState('test');
            s = applySpookyMove(s, 0, 8);
            s = applySpookyMove(s, 0, 4);
            s = applySpookyMove(s, 1, 7);
            s = applySpookyMove(s, 8, 4);
            const res = propagateFullCollapse(s.cells, 1, 0, new Set([1, 2]));
            expect(res).not.toBeNull();
            expect(res!.cells.some(c => c.spooky.some(x => x.moveId === 3))).toBe(true);
        });
    });

    describe('disconnected components and longer cycles', () => {
        it('loop collapse when another spooky subgraph is disconnected from the cycle', () => {
            let s = createInitialState('test');
            s = applySpookyMove(s, 0, 8);
            s = applySpookyMove(s, 0, 4);
            s = applySpookyMove(s, 1, 7);
            s = applySpookyMove(s, 8, 4);
            expect(s.phase).toBe('collapse_choice');
            expect(s.collapseOptions).toHaveLength(2);
            expect(s.cells[1].spooky.length + s.cells[7].spooky.length).toBeGreaterThan(0);
        });

        it('applySpookyMove succeeds on a four-move perimeter loop', () => {
            let s = createInitialState('sq');
            s = applySpookyMove(s, 0, 1);
            s = applySpookyMove(s, 1, 2);
            s = applySpookyMove(s, 2, 3);
            s = applySpookyMove(s, 3, 0);
            expect(s.phase).toBe('collapse_choice');
            expect(s.triggerMoveId).toBe(4);
            expect(s.collapseOptions).toHaveLength(2);
        });

        it('keeps disjoint spookies after collapsing a four-cycle', () => {
            let s = createInitialState('sq2');
            s = applySpookyMove(s, 0, 1);
            s = applySpookyMove(s, 1, 2);
            s = applySpookyMove(s, 6, 7);
            s = applySpookyMove(s, 2, 3);
            s = applySpookyMove(s, 3, 0);
            expect(s.phase).toBe('collapse_choice');
            s = applyCollapseChoice(s, 0);
            const stillSpooky = s.cells.some(c => c.spooky.length > 0);
            expect(stillSpooky).toBe(true);
            expect(activeMoveEndpoints(s.cells).get(3)).toEqual([6, 7]);
        });
    });

    describe('collapse option previews', () => {
        it('previews use a branch move on the cycle (prefers lowest id that works) and indices 0 and 1', () => {
            let s = createInitialState('test');
            s = applySpookyMove(s, 0, 8);
            s = applySpookyMove(s, 0, 4);
            s = applySpookyMove(s, 8, 4);
            const idxs = s.collapseOptions!.map(o => o.index).sort();
            expect(idxs).toEqual([0, 1]);
            expect(s.collapseOptions!.every(o => o.summaryLine.includes('Lock'))).toBe(true);
        });
    });

    describe('player turn alternation across collapse', () => {
        it('after X closes the loop O is chooser; after O picks a branch O plays the next spooky move', () => {
            let s = createInitialState('t');
            expect(s.currentPlayer).toBe(0);
            s = applySpookyMove(s, 0, 8);
            expect(s.currentPlayer).toBe(1);
            s = applySpookyMove(s, 0, 4);
            expect(s.currentPlayer).toBe(0);
            s = applySpookyMove(s, 8, 4);
            expect(s.currentPlayer).toBe(1);
            s = applyCollapseChoice(s, 0);
            expect(s.currentPlayer).toBe(1);
        });
    });

    describe('regression: parallel spookies on same cell pair inside collapse component', () => {
        it('cascade locks a hanging mark when loop collapse blocks its other endpoint', () => {
            const cells = freshCells();
            cells[2].spooky.push({ player: 'X', moveId: 5 }, { player: 'O', moveId: 6 });
            cells[6].spooky.push({ player: 'X', moveId: 5 }, { player: 'X', moveId: 9 });
            cells[7].spooky.push({ player: 'O', moveId: 6 }, { player: 'X', moveId: 9 });
            cells[1].spooky.push({ player: 'X', moveId: 10 });
            cells[8].classical = { player: 'X', moveId: 99 };
            cells[8].spooky.push({ player: 'X', moveId: 10 });
            const cycle = new Set([5, 6, 9]);
            const r = propagateFullCollapse(cells, 5, 6, cycle)!;
            expect(r.cells[8].spooky).toEqual([]);
            expect(r.cells[1].classical).toEqual({ player: 'X', moveId: 10 });
            expect(
                r.cells.every(c => c.classical === null || c.spooky.every(s => s.moveId === c.classical!.moveId))
            ).toBe(true);
        });

        it('loop close is illegal when parallel marks on the same pair cannot both cascade', () => {
            const cells = freshCells();
            cells[0].classical = { player: 'O', moveId: 2 };
            cells[1].classical = { player: 'O', moveId: 4 };
            cells[3].classical = { player: 'X', moveId: 3 };
            cells[4].classical = { player: 'X', moveId: 1 };
            cells[2].spooky.push(
                { player: 'X', moveId: 5 },
                { player: 'O', moveId: 6 },
                { player: 'X', moveId: 7 },
                { player: 'O', moveId: 8 }
            );
            cells[5].spooky.push({ player: 'X', moveId: 7 }, { player: 'O', moveId: 8 });
            cells[6].spooky.push({ player: 'X', moveId: 5 });
            cells[7].spooky.push({ player: 'O', moveId: 6 });
            const s: QuantumTTTState = {
                gameId: 'repro',
                cells,
                nextMoveId: 9,
                currentPlayer: 0,
                phase: 'playing',
                winner: null,
                outcomeDetail: null
            };
            expect(() => applySpookyMove(s, 6, 7)).toThrow(IllegalSpookyMoveError);
        });
    });

    describe('illegal loop close with no collapse branches', () => {
        it('throws IllegalSpookyMoveError when cycle triggers but propagation has no valid outcomes', () => {
            const s = screenshotBlockedCycleBoard();
            expect(() => applySpookyMove(s, 2, 7)).toThrow(IllegalSpookyMoveError);
            expect(listLegalSpookyMoves(s).some(([a, b]) => a + b === 9 && a !== b)).toBe(false);
        });

        it('is illegal with endpoints reversed (same unordered pair)', () => {
            const s = screenshotBlockedCycleBoard();
            expect(() => applySpookyMove(s, 7, 2)).toThrow(IllegalSpookyMoveError);
        });

        it('still allows other pairs that complete legal collapses on the same board', () => {
            const s = screenshotBlockedCycleBoard();
            expect(() => applySpookyMove(s, 2, 5)).not.toThrow();
            expect(() => applySpookyMove(screenshotBlockedCycleBoard(), 5, 7)).not.toThrow();
        });

        it('listLegalSpookyMoves: every listed pair applies without throw', () => {
            const s = screenshotBlockedCycleBoard();
            for (const [a, b] of listLegalSpookyMoves(s)) {
                expect(() => applySpookyMove(s, a, b)).not.toThrow();
            }
        });

        it('throws IllegalSpookyMoveError on minimal hub-locked triangle close', () => {
            const s = hubLockedTriangleIllegalClose();
            expect(() => applySpookyMove(s, 2, 3)).toThrow(IllegalSpookyMoveError);
            expect(listLegalSpookyMoves(s).some(([a, b]) => (a === 2 && b === 3) || (a === 3 && b === 2))).toBe(false);
        });

        it('listLegalSpookyMoves on hub-locked triangle: every listing applies', () => {
            const s = hubLockedTriangleIllegalClose();
            for (const [a, b] of listLegalSpookyMoves(s)) {
                expect(() => applySpookyMove(s, a, b)).not.toThrow();
            }
        });
    });

    describe('cycle collapse edge cases', () => {
        it('collapseCycleMoveIds recomputes when collapsePendingCycleMoveIds is cleared', () => {
            let s = createInitialState('recompute-cycle');
            s = applySpookyMove(s, 0, 8);
            s = applySpookyMove(s, 0, 4);
            s = applySpookyMove(s, 8, 4);
            const expected = [...collapseCycleMoveIds(s)!].sort((x, y) => x - y);
            const stripped: QuantumTTTState = { ...s, collapsePendingCycleMoveIds: undefined };
            expect(collapseCycleMoveIds(stripped)?.sort((x, y) => x - y)).toEqual(expected);
        });

        it('findCycleClosingNewEdge accepts either endpoint order for the closing pair (same cycle edges)', () => {
            const cells = freshCells();
            cells[0].spooky.push({ player: 'X', moveId: 1 });
            cells[1].spooky.push({ player: 'X', moveId: 1 });
            cells[1].spooky.push({ player: 'O', moveId: 2 });
            cells[2].spooky.push({ player: 'O', moveId: 2 });
            cells[2].spooky.push({ player: 'X', moveId: 3 });
            cells[3].spooky.push({ player: 'X', moveId: 3 });
            const before = activeMoveEndpoints(cells);
            const c03 = findCycleClosingNewEdge(before, 4, 3, 0);
            const c30 = findCycleClosingNewEdge(before, 4, 0, 3);
            expect(c03).not.toBeNull();
            expect(c30).not.toBeNull();
            expect(new Set(c03!.cycleMoveIds)).toEqual(new Set([1, 2, 3, 4]));
            expect(new Set(c30!.cycleMoveIds)).toEqual(new Set([1, 2, 3, 4]));
        });

        it('five-edge loop enters collapse_choice with two previews and five cycle move ids', () => {
            let s = createInitialState('pent-loop');
            s = applySpookyMove(s, 0, 1);
            s = applySpookyMove(s, 1, 4);
            s = applySpookyMove(s, 4, 7);
            s = applySpookyMove(s, 7, 8);
            s = applySpookyMove(s, 8, 0);
            expect(s.phase).toBe('collapse_choice');
            expect(new Set(collapseCycleMoveIds(s)!)).toEqual(new Set([1, 2, 3, 4, 5]));
            expect(s.collapseOptions).toHaveLength(2);
            const cycleIds = new Set(collapseCycleMoveIds(s)!);
            expect(
                s.collapseOptions!.every(o => o.cellsAfter.every(c => c.spooky.every(sp => !cycleIds.has(sp.moveId))))
            ).toBe(true);
        });

        it('applySpookyMove rejects a corrupted spooky graph (orphan half-edge)', () => {
            const cells = freshCells();
            cells[0].spooky.push({ player: 'X', moveId: 1 });
            cells[1].spooky.push({ player: 'X', moveId: 1 });
            cells[2].spooky.push({ player: 'X', moveId: 1 });
            const s: QuantumTTTState = {
                ...createInitialState('bad-graph'),
                cells,
                nextMoveId: 2
            };
            expect(() => applySpookyMove(s, 2, 3)).toThrow(/expected 2 cells, got 3/);
        });

        it('propagateFullCollapse returns null when restricted cycle hits double-blocked edge', () => {
            const cells = freshCells();
            cells[1].classical = { player: 'X', moveId: 99 };
            cells[1].spooky.push({ player: 'X', moveId: 1 }, { player: 'O', moveId: 2 });
            cells[2].spooky.push({ player: 'X', moveId: 1 });
            cells[3].spooky.push({ player: 'O', moveId: 2 });
            cells[2].spooky.push({ player: 'X', moveId: 3 });
            cells[3].spooky.push({ player: 'X', moveId: 3 });
            const cycle = new Set([1, 2, 3]);
            expect(propagateFullCollapse(cells, 1, 2, cycle)).toBeNull();
            expect(propagateFullCollapse(cells, 2, 3, cycle)).toBeNull();
            expect(propagateFullCollapse(cells, 3, 2, cycle)).toBeNull();
        });

        it('forced parallel two-cell collapse always yields two previews after stacked parallel strip', () => {
            const cells = freshCells();
            const locks: Array<{ i: number; mark: 'X' | 'O'; mid: number }> = [
                { i: 0, mark: 'X', mid: 90 },
                { i: 1, mark: 'O', mid: 91 },
                { i: 2, mark: 'X', mid: 92 },
                { i: 3, mark: 'O', mid: 93 },
                { i: 4, mark: 'X', mid: 94 },
                { i: 5, mark: 'O', mid: 95 },
                { i: 8, mark: 'O', mid: 96 }
            ];
            for (const { i, mark, mid } of locks) {
                cells[i].classical = { player: mark, moveId: mid };
            }
            cells[6].spooky.push({ player: 'X', moveId: 1 }, { player: 'X', moveId: 2 });
            cells[7].spooky.push({ player: 'X', moveId: 1 }, { player: 'X', moveId: 2 });
            const s0: QuantumTTTState = {
                gameId: 'parallel-strip',
                cells,
                nextMoveId: 3,
                currentPlayer: 1,
                phase: 'playing',
                winner: null,
                outcomeDetail: null
            };
            const s1 = applySpookyMove(s0, 6, 7);
            expect(s1.phase).toBe('collapse_choice');
            expect(s1.collapseOptions).toHaveLength(2);
            expect(s1.collapsePendingCycleMoveIds).toEqual([2, 3]);
        });

        it('triangle collapse options both finalize to classical-only cycle marks (no leftover cycle spookies)', () => {
            let s = createInitialState('tri-clean');
            s = applySpookyMove(s, 0, 8);
            s = applySpookyMove(s, 0, 4);
            s = applySpookyMove(s, 8, 4);
            const ids = collapseCycleMoveIds(s)!;
            const idSet = new Set(ids);
            for (const opt of s.collapseOptions!) {
                expect(opt.cellsAfter.every(c => c.spooky.every(sp => !idSet.has(sp.moveId)))).toBe(true);
            }
        });

        it('detour cycle using parallel pair edges is detected via alternate path (move 6 closes 0–8 loop)', () => {
            const cells = freshCells();
            cells[0].spooky.push({ player: 'X', moveId: 1 });
            cells[8].spooky.push({ player: 'X', moveId: 1 });
            cells[0].spooky.push({ player: 'X', moveId: 5 });
            cells[8].spooky.push({ player: 'X', moveId: 5 });
            cells[0].spooky.push({ player: 'O', moveId: 2 });
            cells[4].spooky.push({ player: 'O', moveId: 2 });
            cells[4].spooky.push({ player: 'O', moveId: 3 });
            cells[8].spooky.push({ player: 'O', moveId: 3 });
            const before = activeMoveEndpoints(cells);
            const cycle = findCycleClosingNewEdge(before, 6, 0, 8);
            expect(cycle).not.toBeNull();
            expect(new Set(cycle!.cycleMoveIds)).toEqual(new Set([2, 3, 6]));
        });

        it('collapse previews never leave foreign spooks on locked squares', () => {
            const cells = freshCells();
            cells[2].spooky.push({ player: 'X', moveId: 5 }, { player: 'O', moveId: 6 });
            cells[6].spooky.push({ player: 'X', moveId: 5 }, { player: 'X', moveId: 9 });
            cells[7].spooky.push({ player: 'O', moveId: 6 }, { player: 'X', moveId: 9 });
            cells[1].spooky.push({ player: 'X', moveId: 10 });
            cells[8].classical = { player: 'X', moveId: 99 };
            cells[8].spooky.push({ player: 'X', moveId: 10 });
            const cycle = new Set([5, 6, 9]);
            const r = propagateFullCollapse(cells, 5, 6, cycle)!;
            expect(r.cells[8].spooky).toEqual([]);
            expect(r.cells[1].classical).toEqual({ player: 'X', moveId: 10 });
            expect(
                r.cells.every(c => c.classical === null || c.spooky.every(s => s.moveId === c.classical!.moveId))
            ).toBe(true);
        });
    });

    describe('stalemate when no legal spooky pairs', () => {
        it('ends in stalemate draw when only one classical-open square remains (no row win)', () => {
            const cells = freshCells();
            const locks: Array<{ i: number; mark: 'X' | 'O'; mid: number }> = [
                { i: 0, mark: 'X', mid: 301 },
                { i: 1, mark: 'O', mid: 302 },
                { i: 2, mark: 'X', mid: 303 },
                { i: 3, mark: 'O', mid: 304 },
                { i: 4, mark: 'X', mid: 305 },
                { i: 5, mark: 'O', mid: 306 },
                { i: 6, mark: 'O', mid: 307 },
                { i: 7, mark: 'X', mid: 308 }
            ];
            for (const { i, mark, mid } of locks) {
                cells[i].classical = { player: mark, moveId: mid };
            }
            const s: QuantumTTTState = {
                gameId: 'one-open',
                cells,
                nextMoveId: 400,
                currentPlayer: 0,
                phase: 'playing',
                winner: null,
                outcomeDetail: null
            };
            expect(listLegalSpookyMoves(s)).toEqual([]);
            const r = resolveStalemateWhenNoLegalSpooky(s);
            expect(r.phase).toBe('completed');
            expect(r.winner).toBe('draw');
            expect(r.outcomeDetail?.kind).toBe('draw');
        });

        it('ends in stalemate draw with no classical marks after parallel pairs exhaust legal moves', () => {
            /** 16-move game: parallel same-pair links only (no detour loops), then stalemate draw. */
            const moves: [number, number][] = [
                [4, 8],
                [2, 5],
                [4, 5],
                [4, 8],
                [2, 3],
                [4, 5],
                [4, 6],
                [2, 3],
                [0, 3],
                [4, 6],
                [1, 4],
                [7, 8],
                [2, 5],
                [1, 4],
                [7, 8],
                [0, 3]
            ];

            let s = createInitialState('parallel-stalemate');
            for (const [a, b] of moves) {
                s = applySpookyMove(s, a, b);
                expect(s.phase).not.toBe('collapse_choice');
            }

            expect(s.phase).toBe('completed');
            expect(s.winner).toBe('draw');
            expect(s.nextMoveId).toBe(17);
            expect(s.cells.every(c => c.classical === null)).toBe(true);
            expect(s.outcomeDetail?.kind).toBe('draw');
            expect(s.outcomeDetail?.explanation).toMatch(/stalemate draw/i);
            expect(listLegalSpookyMoves(s)).toEqual([]);
        });

        it('declares a classical winner when no spooky placement is possible but a row exists', () => {
            const cells = freshCells();
            cells[0].classical = { player: 'X', moveId: 1 };
            cells[1].classical = { player: 'X', moveId: 2 };
            cells[2].classical = { player: 'X', moveId: 3 };
            cells[3].classical = { player: 'O', moveId: 11 };
            cells[4].classical = { player: 'X', moveId: 12 };
            cells[5].classical = { player: 'O', moveId: 13 };
            cells[6].classical = { player: 'O', moveId: 14 };
            cells[7].classical = { player: 'X', moveId: 15 };
            const s: QuantumTTTState = {
                gameId: 'win-one-open',
                cells,
                nextMoveId: 99,
                currentPlayer: 1,
                phase: 'playing',
                winner: null,
                outcomeDetail: null
            };
            expect(listLegalSpookyMoves(s)).toEqual([]);
            const r = resolveStalemateWhenNoLegalSpooky(s);
            expect(r.phase).toBe('completed');
            expect(r.winner).toBe(0);
            expect(r.outcomeDetail?.kind).toBe('single');
        });

        it('leaves an opening position unchanged', () => {
            const s = createInitialState('fresh');
            expect(resolveStalemateWhenNoLegalSpooky(s)).toBe(s);
        });
    });
});
