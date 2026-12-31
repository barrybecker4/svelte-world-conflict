import { describe, expect, it } from 'vitest';
import {
    cellFromPointer,
    findPawnAt,
    findPawnsAt,
    homeOwnerAt,
    orderPawnsForDisplay
} from './boardModel';
import { createInitialState } from '#lib/game/state.js';

describe('boardModel', () => {
    it('finds pawns on the grid', () => {
        const state = createInitialState();
        expect(findPawnAt(state.pawns, 10, 3)).toEqual({ seat: 0, index: 0 });
    });

    it('finds every pawn when two share a cell after a win', () => {
        const state = createInitialState();
        state.pawns[0][0] = { r: 3, c: 3 };
        // Seat 1 index 0 already starts on (3,3).
        expect(findPawnsAt(state.pawns, 3, 3)).toEqual([
            { seat: 0, index: 0 },
            { seat: 1, index: 0 }
        ]);
        expect(orderPawnsForDisplay(findPawnsAt(state.pawns, 3, 3), 0).map(p => p.seat)).toEqual([
            1, 0
        ]);
    });

    it('maps pointer position to a cell', () => {
        const rect = { left: 0, top: 0 } as DOMRect;
        const cell = cellFromPointer(50, 50, rect, 8, 48, 44);
        expect(cell).toEqual({ r: 0, c: 0 });
    });

    it('returns null outside the board', () => {
        const rect = { left: 0, top: 0 } as DOMRect;
        expect(cellFromPointer(-10, 50, rect, 8, 48, 44)).toBeNull();
    });

    it('identifies home cells', () => {
        expect(homeOwnerAt(10, 3)).toBe(0);
        expect(homeOwnerAt(3, 7)).toBe(1);
        expect(homeOwnerAt(0, 0)).toBeNull();
    });
});
