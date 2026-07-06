import type { GridSize } from '../constants';

export type BaseSize = 2 | 3 | 4;
export type CellKey = string;

export function gridSizeToBaseSize(gridSize: GridSize): BaseSize {
    return Math.sqrt(gridSize) as BaseSize;
}

export function baseSizeToGridSize(baseSize: BaseSize): GridSize {
    return (baseSize * baseSize) as GridSize;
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
