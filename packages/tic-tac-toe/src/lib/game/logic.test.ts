import { describe, expect, it } from 'vitest';
import { applyMove, createInitialState, getWinner, getWinningLine } from './logic';
import type { CellMark, TTTState } from './types';

function board(cells: CellMark[]): TTTState['board'] {
    return cells as TTTState['board'];
}

function stateFrom(cells: CellMark[], currentPlayer: 0 | 1 = 0): TTTState {
    return {
        gameId: 'ttt-test',
        board: board(cells),
        currentPlayer,
        winner: null
    };
}

describe('createInitialState', () => {
    it('starts with an empty board and player 0 to move', () => {
        expect(createInitialState('g1')).toEqual({
            gameId: 'g1',
            board: ['', '', '', '', '', '', '', '', ''],
            currentPlayer: 0,
            winner: null
        });
    });
});

describe('getWinner', () => {
    const rows: [number, number, number][] = [
        [0, 1, 2],
        [3, 4, 5],
        [6, 7, 8]
    ];
    const cols: [number, number, number][] = [
        [0, 3, 6],
        [1, 4, 7],
        [2, 5, 8]
    ];
    const diagonals: [number, number, number][] = [
        [0, 4, 8],
        [2, 4, 6]
    ];

    it.each(rows)('detects X win on row %i-%i-%i', (a, b, c) => {
        const cells = Array(9).fill('') as CellMark[];
        cells[a] = 'X';
        cells[b] = 'X';
        cells[c] = 'X';
        expect(getWinner(board(cells))).toBe(0);
        expect(getWinningLine(board(cells))).toEqual([a, b, c]);
    });

    it.each(cols)('detects O win on column %i-%i-%i', (a, b, c) => {
        const cells = Array(9).fill('') as CellMark[];
        cells[a] = 'O';
        cells[b] = 'O';
        cells[c] = 'O';
        expect(getWinner(board(cells))).toBe(1);
        expect(getWinningLine(board(cells))).toEqual([a, b, c]);
    });

    it.each(diagonals)('detects win on diagonal %i-%i-%i', (a, b, c) => {
        const cells = Array(9).fill('') as CellMark[];
        cells[a] = 'X';
        cells[b] = 'X';
        cells[c] = 'X';
        expect(getWinner(board(cells))).toBe(0);
        expect(getWinningLine(board(cells))).toEqual([a, b, c]);
    });

    it('returns draw on a full board with no line', () => {
        expect(getWinner(board(['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X']))).toBe('draw');
        expect(getWinningLine(board(['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X']))).toBeNull();
    });

    it('returns null while the game is unfinished', () => {
        expect(getWinner(board(['X', 'O', '', '', '', '', '', '', '']))).toBeNull();
        expect(getWinningLine(board(['X', 'O', '', '', '', '', '', '', '']))).toBeNull();
    });
});

describe('applyMove', () => {
    it('places X then O and advances the turn', () => {
        const afterX = applyMove(createInitialState('g1'), 4);
        expect(afterX.board[4]).toBe('X');
        expect(afterX.currentPlayer).toBe(1);
        expect(afterX.winner).toBeNull();

        const afterO = applyMove(afterX, 0);
        expect(afterO.board[0]).toBe('O');
        expect(afterO.currentPlayer).toBe(0);
    });

    it('keeps currentPlayer on a winning move', () => {
        const before = stateFrom(['X', 'X', '', 'O', 'O', '', '', '', ''], 0);
        const won = applyMove(before, 2);
        expect(won.winner).toBe(0);
        expect(won.currentPlayer).toBe(0);
        expect(won.board[2]).toBe('X');
    });

    it('rejects occupied cells and out-of-range indexes', () => {
        const started = applyMove(createInitialState('g1'), 0);
        expect(() => applyMove(started, 0)).toThrow('Invalid move');
        expect(() => applyMove(createInitialState('g1'), -1)).toThrow('Invalid move');
        expect(() => applyMove(createInitialState('g1'), 9)).toThrow('Invalid move');
    });

    it('marks a draw when the board fills without a winner', () => {
        // X O X
        // X O O
        // O X _
        const before = stateFrom(['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', ''], 0);
        const drawn = applyMove(before, 8);
        expect(drawn.winner).toBe('draw');
        expect(drawn.board[8]).toBe('X');
    });
});
