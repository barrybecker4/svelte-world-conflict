import type { GridSize } from '../constants';

export type BaseSize = 2 | 3 | 4;
export type CellKey = string;

export function gridSizeToBaseSize(gridSize: GridSize): BaseSize {
    const base = Math.sqrt(gridSize);
    if (base !== 2 && base !== 3 && base !== 4) {
        throw new Error(`Invalid gridSize: ${gridSize}`);
    }
    return base;
}

export function baseSizeToGridSize(baseSize: BaseSize): GridSize {
    const size = baseSize * baseSize;
    if (size !== 4 && size !== 9 && size !== 16) {
        throw new Error(`Invalid baseSize: ${baseSize}`);
    }
    return size;
}

export function edgeLength(baseSize: BaseSize): number {
    return baseSize * baseSize;
}

export function cellKey(row: number, col: number): CellKey {
    return `${row},${col}`;
}

export function parseCellKey(key: CellKey): [number, number] {
    const [r, c] = key.split(',').map(Number);
    return [r!, c!];
}

export function slotKey(slot: number): string {
    return String(slot);
}
