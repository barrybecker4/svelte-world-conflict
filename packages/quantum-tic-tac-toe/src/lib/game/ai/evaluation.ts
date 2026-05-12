import type { CellState, PlayerMark, QuantumTTTState } from '../types';
import { WIN_LINES, listLegalSpookyMoves } from '../logic';

function markForSlot(slot: 0 | 1): PlayerMark {
    return slot === 0 ? 'X' : 'O';
}

function classicalLineScore(cells: CellState[], line: [number, number, number], myMark: PlayerMark): number {
    let mine = 0;
    let theirs = 0;
    let emptyClass = 0;
    for (const i of line) {
        const c = cells[i].classical;
        if (!c) emptyClass++;
        else if (c.player === myMark) mine++;
        else theirs++;
    }
    if (theirs === 3) return -2000;
    if (mine === 3) return 2000;
    if (theirs === 2 && emptyClass === 1) return -120;
    if (mine === 2 && emptyClass === 1) return 120;
    if (mine === 1 && emptyClass === 2) return 8;
    if (theirs === 1 && emptyClass === 2) return -5;
    return 0;
}

function evaluateNonTerminal(state: QuantumTTTState, perspective: 0 | 1): number {
    const myMark = markForSlot(perspective);
    let sum = 0;
    for (const line of WIN_LINES) {
        sum += classicalLineScore(state.cells, line, myMark);
    }
    if (state.phase === 'playing') {
        const mob = listLegalSpookyMoves(state).length;
        sum += state.currentPlayer === perspective ? mob * 0.12 : -mob * 0.08;
    }
    return sum;
}

export function evaluateState(state: QuantumTTTState, perspective: 0 | 1): number {
    if (state.winner === 'draw') return 0;
    if (state.winner === perspective) return 1_000_000;
    if (state.winner !== null) return -1_000_000;
    return evaluateNonTerminal(state, perspective);
}
