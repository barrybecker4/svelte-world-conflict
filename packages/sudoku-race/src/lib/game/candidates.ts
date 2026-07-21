import type { GridSize } from './constants';
import { parseCellKey } from './grid/keys';
import { getComponentsForGridSize } from './csp/components';
import { valuesMapFromGrid } from './csp/values';

export type CandidatesByCell = Record<string, number[]>;

export function getCandidatesByCell(board: number[][], gridSize: GridSize): CandidatesByCell {
    const comps = getComponentsForGridSize(gridSize);
    const values = valuesMapFromGrid(board, comps);
    if (!values) return {};

    const result: CandidatesByCell = {};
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
