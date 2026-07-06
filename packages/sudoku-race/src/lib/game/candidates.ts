import type { GridSize } from './constants';
import { cellKey, getComponentsForGridSize, parseCellKey, valuesMapFromGrid } from './units';

export type CandidatesByCell = Record<string, number[]>;

function naiveCandidatesForCell(board: number[][], gridSize: GridSize, row: number, col: number): number[] {
    if (board[row]?.[col]) return [];

    const boxSize = Math.sqrt(gridSize);
    const used = new Set<number>();

    for (let c = 0; c < gridSize; c++) {
        const v = board[row]?.[c];
        if (v) used.add(v);
    }
    for (let r = 0; r < gridSize; r++) {
        const v = board[r]?.[col];
        if (v) used.add(v);
    }

    const boxRow = Math.floor(row / boxSize) * boxSize;
    const boxCol = Math.floor(col / boxSize) * boxSize;
    for (let r = boxRow; r < boxRow + boxSize; r++) {
        for (let c = boxCol; c < boxCol + boxSize; c++) {
            const v = board[r]?.[c];
            if (v) used.add(v);
        }
    }

    const candidates: number[] = [];
    for (let d = 1; d <= gridSize; d++) {
        if (!used.has(d)) candidates.push(d);
    }
    return candidates;
}

export function getCandidatesByCell(board: number[][], gridSize: GridSize): CandidatesByCell {
    const comps = getComponentsForGridSize(gridSize);
    const values = valuesMapFromGrid(board, comps);
    const result: CandidatesByCell = {};

    if (values) {
        for (const key of comps.allCells) {
            const [row, col] = parseCellKey(key);
            if (board[row]?.[col]) continue;
            const set = values[key];
            if (set && set.size > 0) {
                result[key] = [...set].sort((a, b) => a - b);
            }
        }
        return result;
    }

    for (let row = 0; row < gridSize; row++) {
        for (let col = 0; col < gridSize; col++) {
            if (board[row]?.[col]) continue;
            const candidates = naiveCandidatesForCell(board, gridSize, row, col);
            if (candidates.length > 0) {
                result[cellKey(row, col)] = candidates;
            }
        }
    }

    return result;
}
