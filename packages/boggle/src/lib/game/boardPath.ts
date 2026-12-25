import { cellLetters } from './gridTiles';

export type BoardCell = { r: number; c: number };

export type CellRect = { left: number; top: number; width: number; height: number };

/** Fraction of each cell that counts as a hit (centered). Edges/gaps are ignored. */
export const DRAG_HIT_INSET = 0.65;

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

/**
 * Extend or backtrack a path while dragging across adjacent cells.
 * Backtracks only onto the immediately previous cell; grazing older path
 * cells (e.g. on a diagonal) leaves the path unchanged.
 */
export function applyCellDragEnter(path: BoardCell[], r: number, c: number, gridSize: number): BoardCell[] {
    if (r < 0 || r >= gridSize || c < 0 || c >= gridSize) return path;

    const cell = { r, c };
    if (path.length === 0) return [cell];

    const last = path[path.length - 1]!;
    if (last.r === r && last.c === c) return path;

    const prev = path[path.length - 2];
    if (prev && prev.r === r && prev.c === c) {
        return path.slice(0, -1);
    }

    if (path.some(p => p.r === r && p.c === c)) return path;

    if (!isAdjacent(last, cell)) return path;

    return [...path, cell];
}

/**
 * Resolve which board cell a pointer is over using an inset hit region.
 * Points in gaps or near cell edges return null so the path does not flicker.
 */
export function cellFromPointInset(
    clientX: number,
    clientY: number,
    rects: CellRect[][],
    inset: number = DRAG_HIT_INSET
): BoardCell | null {
    if (rects.length === 0) return null;
    const scale = Math.min(1, Math.max(0.1, inset));
    let best: BoardCell | null = null;
    let bestDist = Infinity;

    for (let r = 0; r < rects.length; r++) {
        const row = rects[r]!;
        for (let c = 0; c < row.length; c++) {
            const rect = row[c]!;
            if (rect.width <= 0 || rect.height <= 0) continue;

            const cx = rect.left + rect.width / 2;
            const cy = rect.top + rect.height / 2;
            const halfW = (rect.width * scale) / 2;
            const halfH = (rect.height * scale) / 2;

            if (clientX < cx - halfW || clientX > cx + halfW || clientY < cy - halfH || clientY > cy + halfH) {
                continue;
            }

            const dist = (clientX - cx) ** 2 + (clientY - cy) ** 2;
            if (dist < bestDist) {
                bestDist = dist;
                best = { r, c };
            }
        }
    }

    return best;
}

export function wordFromPath(grid: string[][], path: BoardCell[]): string {
    return path.map(({ r, c }) => cellLetters(grid[r]![c]!)).join('');
}

export function pathIndex(path: BoardCell[], r: number, c: number): number {
    return path.findIndex(p => p.r === r && p.c === c);
}
