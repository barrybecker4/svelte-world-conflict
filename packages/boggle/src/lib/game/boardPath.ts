import { cellLetters } from './gridTiles';

export type BoardCell = { r: number; c: number };

export function isAdjacent(a: BoardCell, b: BoardCell): boolean {
    return Math.abs(a.r - b.r) <= 1 && Math.abs(a.c - b.c) <= 1;
}

export function applyCellTap(path: BoardCell[], r: number, c: number, gridSize: number): BoardCell[] {
    if (r < 0 || r >= gridSize || c < 0 || c >= gridSize) return path;

    const cell = { r, c };
    const last = path[path.length - 1];

    if (last && last.r === r && last.c === c) {
        return path.slice(0, -1);
    }

    const existingIndex = path.findIndex(p => p.r === r && p.c === c);
    if (existingIndex >= 0) {
        return path.slice(0, existingIndex + 1);
    }

    if (last && !isAdjacent(last, cell)) {
        return [cell];
    }

    return [...path, cell];
}

/** Extend or backtrack a path while finger-dragging across adjacent cells. */
export function applyCellDragEnter(path: BoardCell[], r: number, c: number, gridSize: number): BoardCell[] {
    if (r < 0 || r >= gridSize || c < 0 || c >= gridSize) return path;

    const cell = { r, c };
    if (path.length === 0) return [cell];

    const last = path[path.length - 1]!;
    if (last.r === r && last.c === c) return path;

    const existingIndex = path.findIndex(p => p.r === r && p.c === c);
    if (existingIndex >= 0) {
        return path.slice(0, existingIndex + 1);
    }

    if (!isAdjacent(last, cell)) return path;

    return [...path, cell];
}

export function wordFromPath(grid: string[][], path: BoardCell[]): string {
    return path.map(({ r, c }) => cellLetters(grid[r]![c]!)).join('');
}

export function pathIndex(path: BoardCell[], r: number, c: number): number {
    return path.findIndex(p => p.r === r && p.c === c);
}
