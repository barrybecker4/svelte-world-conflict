import type { CellState, ClassicalMark, PlayerMark, QuantumTTTState } from '../types';

export function emptyCell(): CellState {
    return { classical: null, spooky: [] };
}

export function createInitialState(gameId: string): QuantumTTTState {
    return {
        gameId,
        cells: Array.from({ length: 9 }, () => emptyCell()),
        nextMoveId: 1,
        currentPlayer: 0,
        phase: 'playing',
        winner: null,
        outcomeDetail: null
    };
}

export function cloneCells(cells: CellState[]): CellState[] {
    return cells.map(c => ({
        classical: c.classical ? { ...c.classical } : null,
        spooky: c.spooky.map(s => ({ ...s }))
    }));
}

export function slotToMark(slot: 0 | 1): PlayerMark {
    return slot === 0 ? 'X' : 'O';
}

export function removeSpookyFromCell(cell: CellState, moveId: number): void {
    cell.spooky = cell.spooky.filter(s => s.moveId !== moveId);
}

export function placeClassical(cell: CellState, mark: ClassicalMark): boolean {
    if (cell.classical !== null && cell.classical.moveId !== mark.moveId) {
        return false;
    }
    cell.classical = mark;
    removeSpookyFromCell(cell, mark.moveId);
    return true;
}

export function cellBlocksMove(work: CellState[], cellIdx: number, moveId: number): boolean {
    const c = work[cellIdx].classical;
    return c !== null && c.moveId !== moveId;
}
