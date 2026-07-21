import type { GridSize } from './constants';
import { cellKey, parseCellKey } from './grid/keys';
import { getComponentsForGridSize } from './csp/components';

export type ConflictUnit = 'row' | 'column' | 'box';

export interface CellCoord {
    row: number;
    col: number;
}

export interface DigitConflict {
    unit: ConflictUnit;
    peers: CellCoord[];
}

export interface CellConflicts {
    conflicts: DigitConflict[];
    /** Empty when there are no same-digit peers in any unit. */
    summary: string;
    peerKeys: Set<string>;
}

function unitKind(unit: string[], row: number, col: number): ConflictUnit {
    const sameRow = unit.every(k => parseCellKey(k)[0] === row);
    if (sameRow) return 'row';
    const sameCol = unit.every(k => parseCellKey(k)[1] === col);
    if (sameCol) return 'column';
    return 'box';
}

function formatDigit(value: number, gridSize: number): string {
    if (gridSize === 16 && value > 9) return String.fromCharCode(55 + value);
    return String(value);
}

function unitLabel(unit: ConflictUnit): string {
    if (unit === 'row') return 'row';
    if (unit === 'column') return 'column';
    return 'box';
}

/**
 * Find same-digit peers in the row, column, and box of (row, col).
 * Does not consult the solution — only visible board conflicts.
 */
export function findDigitConflicts(
    board: number[][],
    row: number,
    col: number,
    gridSize: GridSize
): CellConflicts {
    const value = board[row]?.[col] ?? 0;
    if (value === 0) {
        return { conflicts: [], summary: '', peerKeys: new Set() };
    }

    const comps = getComponentsForGridSize(gridSize);
    const key = cellKey(row, col);
    const conflicts: DigitConflict[] = [];
    const peerKeys = new Set<string>();

    for (const unit of comps.units) {
        if (!unit.includes(key)) continue;
        const peers: CellCoord[] = [];
        for (const other of unit) {
            if (other === key) continue;
            const [r, c] = parseCellKey(other);
            if (board[r]?.[c] === value) {
                peers.push({ row: r, col: c });
                peerKeys.add(other);
            }
        }
        if (peers.length > 0) {
            conflicts.push({
                unit: unitKind(unit, row, col),
                peers
            });
        }
    }

    const digit = formatDigit(value, gridSize);
    const summary =
        conflicts.length === 0
            ? ''
            : conflicts.length === 1
              ? `Conflicts with another ${digit} in this ${unitLabel(conflicts[0]!.unit)}`
              : `Conflicts with another ${digit} in this ${conflicts.map(c => unitLabel(c.unit)).join(', ')}`;

    return { conflicts, summary, peerKeys };
}
