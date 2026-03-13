import type { TTTState } from './types';

const LINES: [number, number, number][] = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6]
];

export function createInitialState(gameId: string): TTTState {
    return {
        gameId,
        board: Array(9).fill('') as TTTState['board'],
        currentPlayer: 0,
        winner: null
    };
}

export function getWinner(board: TTTState['board']): null | 0 | 1 | 'draw' {
    for (const [a, b, c] of LINES) {
        const va = board[a];
        const vb = board[b];
        const vc = board[c];
        if (va && va === vb && va === vc) {
            return va === 'X' ? 0 : 1;
        }
    }
    if (board.every(c => c !== '')) {
        return 'draw';
    }
    return null;
}

export function getWinningLine(board: TTTState['board']): [number, number, number] | null {
    for (const line of LINES) {
        const [a, b, c] = line;
        const va = board[a];
        const vb = board[b];
        const vc = board[c];
        if (va && va === vb && va === vc) {
            return line;
        }
    }
    return null;
}

export function applyMove(state: TTTState, cellIndex: number): TTTState {
    if (cellIndex < 0 || cellIndex > 8 || state.board[cellIndex] !== '') {
        throw new Error('Invalid move');
    }
    const mark = state.currentPlayer === 0 ? 'X' : 'O';
    const board = [...state.board] as TTTState['board'];
    board[cellIndex] = mark;
    const winner = getWinner(board);
    const nextPlayer = winner !== null ? state.currentPlayer : (state.currentPlayer === 0 ? 1 : 0);
    return {
        ...state,
        board,
        currentPlayer: nextPlayer as 0 | 1,
        winner
    };
}
