import { describe, expect, it } from 'vitest';
import { computeCapturedValue, sortPlayersByCaptured } from './leaderboard';
import { createInitialState } from '#lib/game/logic/boardSetup.js';
import type { CSCState, Player_ } from '#lib/game/types.js';

function makePlayers(): Player_[] {
    return [
        { slotIndex: 0, name: 'White', color: '#f0e6cc', isAI: false },
        { slotIndex: 1, name: 'Black', color: '#9ca3af', isAI: false }
    ];
}

describe('computeCapturedValue', () => {
    it('is zero for both players on the initial position', () => {
        const state = createInitialState('g1');
        expect(computeCapturedValue(state, 0)).toBe(0);
        expect(computeCapturedValue(state, 1)).toBe(0);
    });

    it('is unaffected by a piece removed from the board without being granted to anyone', () => {
        const state = createInitialState('g1');
        const before = computeCapturedValue(state, 1);
        // Remove one black pawn from the board without granting it to anyone.
        const row = state.board.findIndex(r => r.some(p => p?.type === 'pawn' && p.player === 1));
        const col = state.board[row].findIndex(p => p?.type === 'pawn' && p.player === 1);
        const newBoard = state.board.map(r => [...r]);
        newBoard[row][col] = null;
        const after = computeCapturedValue({ ...state, board: newBoard }, 1);
        expect(after).toBe(before);
    });

    it('counts pieces held in hand', () => {
        const state = createInitialState('g1');
        const withHand: CSCState = { ...state, captures: [['rook'], []] };
        expect(computeCapturedValue(withHand, 0)).toBe(computeCapturedValue(state, 0) + 500);
    });
});

describe('sortPlayersByCaptured', () => {
    it('orders the player with more captured material first', () => {
        const state = createInitialState('g1');
        const withHand: CSCState = { ...state, captures: [['queen'], []] };
        const sorted = sortPlayersByCaptured(makePlayers(), withHand);
        expect(sorted[0].slotIndex).toBe(0);
        expect(sorted[0].captured).toBeGreaterThan(sorted[1].captured);
    });

    it('breaks ties by slotIndex ascending', () => {
        const state = createInitialState('g1');
        const sorted = sortPlayersByCaptured(makePlayers(), state);
        expect(sorted[0].slotIndex).toBe(0);
        expect(sorted[1].slotIndex).toBe(1);
        expect(sorted[0].captured).toBe(sorted[1].captured);
    });
});
