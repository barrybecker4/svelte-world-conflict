import { describe, expect, it } from 'vitest';
import type { CSCState, Piece } from '#lib/game/types.js';
import { iterativeDeepeningSearch } from './minimax';
import { createInitialState } from '#lib/game/logic/boardSetup.js';
import { allMoves } from './searchHooks';

function emptyBoard(): (Piece | null)[][] {
    return Array.from({ length: 8 }, () => new Array(10).fill(null));
}

/**
 * White queen on the same file as the black king — capturing the king wins.
 * Also a hanging black rook on the queen's rank (inferior to king capture).
 */
function queenCanTakeKingState(): CSCState {
    const board = emptyBoard();
    board[0][4] = { type: 'king', player: 0 };
    board[3][4] = { type: 'queen', player: 0 };
    board[7][4] = { type: 'king', player: 1 };
    board[3][7] = { type: 'rook', player: 1 };
    return {
        gameId: 'golden-qxk',
        board,
        currentPlayer: 0,
        captures: [[], []],
        castlingRights: [
            { kingside: false, queenside: false },
            { kingside: false, queenside: false }
        ],
        positionHistory: [],
        phase: 'playing',
        pendingPawnSquare: null,
        winner: null,
        initialKingCol: [4, 4],
        initialRookCols: [
            [0, 9],
            [0, 9]
        ]
    };
}

describe('iterativeDeepeningSearch', () => {
    it(
        'captures the enemy king when available',
        () => {
            const state = queenCanTakeKingState();
            const result = iterativeDeepeningSearch(state, 2_000);
            expect(result).not.toBeNull();
            expect(result!.move).toMatchObject({
                type: 'move',
                from: [3, 4],
                to: [7, 4]
            });
            expect(result!.score).toBeGreaterThan(50000);
        },
        15_000
    );

    it(
        'returns a legal move from a fixed opening within a short budget',
        () => {
            let seed = 42;
            const rng = () => {
                seed = (seed * 1664525 + 1013904223) >>> 0;
                return seed / 0x100000000;
            };
            const state = createInitialState('golden-open', rng);
            const result = iterativeDeepeningSearch(state, 200);
            expect(result).not.toBeNull();
            const legal = allMoves(state);
            expect(legal).toContainEqual(result!.move);
            expect(Math.abs(result!.score)).toBeLessThan(50000);
        },
        15_000
    );
});
