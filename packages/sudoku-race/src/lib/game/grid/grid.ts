import type { GridSize } from '../constants';

export function createEmptyGrid(gridSize: GridSize): number[][] {
    const len = gridSize;
    return Array.from({ length: len }, () => Array.from({ length: len }, () => 0));
}

export function cloneGrid(grid: number[][]): number[][] {
    return grid.map(row => [...row]);
}

export function countNonZeroCells(grid: number[][]): number {
    let count = 0;
    for (const row of grid) {
        for (const v of row) {
            if (v !== 0) count++;
        }
    }
    return count;
}
