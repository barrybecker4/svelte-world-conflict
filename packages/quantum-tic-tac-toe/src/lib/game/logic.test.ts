import { describe, it, expect } from 'vitest';
import {
    createInitialState,
    applySpookyMove,
    applyCollapseChoice,
    activeMoveEndpoints,
    propagateFullCollapse,
    findCycleClosingNewEdge
} from './logic';
import type { CellState } from './types';

describe('quantum tic-tac-toe logic', () => {
    it('places a linked pair and hands turn to opponent when no loop', () => {
        let s = createInitialState('test');
        s = applySpookyMove(s, 0, 8);
        expect(s.phase).toBe('playing');
        expect(s.currentPlayer).toBe(1);
        expect(s.nextMoveId).toBe(2);
        expect(activeMoveEndpoints(s.cells).get(1)).toEqual([0, 8]);
    });

    it('enters collapse_choice when third link closes a triangle', () => {
        let s = createInitialState('test');
        s = applySpookyMove(s, 0, 8);
        s = applySpookyMove(s, 0, 4);
        s = applySpookyMove(s, 8, 4);
        expect(s.phase).toBe('collapse_choice');
        expect(s.triggerMoveId).toBe(3);
        expect(s.chooserSlot).toBe(1);
        expect(s.collapseOptions).toHaveLength(2);
    });

    it('findCycleClosingNewEdge matches triangle edges', () => {
        const cells: CellState[] = Array.from({ length: 9 }, () => ({ classical: null, spooky: [] }));
        cells[0].spooky.push({ player: 'X', moveId: 1 });
        cells[8].spooky.push({ player: 'X', moveId: 1 });
        cells[0].spooky.push({ player: 'O', moveId: 2 });
        cells[4].spooky.push({ player: 'O', moveId: 2 });
        const before = activeMoveEndpoints(cells);
        const c = findCycleClosingNewEdge(before, 3, 8, 4);
        expect(c).not.toBeNull();
        expect(c!.cycleMoveIds).toContain(3);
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
        expect(a!.cells.every((c) => c.spooky.length === 0)).toBe(true);
        expect(b!.cells.every((c) => c.spooky.length === 0)).toBe(true);
        expect(JSON.stringify(a!.cells)).not.toBe(JSON.stringify(b!.cells));
    });

    it('applyCollapseChoice clears spookies and sets next player', () => {
        let s = createInitialState('test');
        s = applySpookyMove(s, 0, 8);
        s = applySpookyMove(s, 0, 4);
        s = applySpookyMove(s, 8, 4);
        s = applyCollapseChoice(s, 0);
        expect(s.phase).toBe('playing');
        expect(s.cells.every((c) => c.spooky.length === 0)).toBe(true);
        expect(s.currentPlayer).toBe(1);
    });

    it('rejects spooky placement on locked squares', () => {
        let s = createInitialState('test');
        s = applySpookyMove(s, 0, 8);
        s = applySpookyMove(s, 0, 4);
        s = applySpookyMove(s, 8, 4);
        s = applyCollapseChoice(s, 0);
        expect(() => applySpookyMove(s, 0, 1)).toThrow();
    });
});
