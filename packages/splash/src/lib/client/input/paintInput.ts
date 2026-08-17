import { SPLASH_CONSTANTS } from '$lib/game/constants/gameConstants';
import { cellIndex, isInBounds } from '$lib/mpm/occupancy';

export interface CanvasCellHit {
    i: number;
    j: number;
    cell: number;
}

/** Map a pointer position on the canvas to a grid cell (i = x, j = y from bottom). */
export function pointerToCell(
    clientX: number,
    clientY: number,
    canvas: HTMLCanvasElement,
    gridN = SPLASH_CONSTANTS.GRID_N
): CanvasCellHit | null {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;
    if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return null;

    const i = Math.floor(nx * gridN);
    // Canvas y=0 is top; grid j=0 is bottom (sim coordinate)
    const j = Math.floor((1 - ny) * gridN);
    if (!isInBounds(i, j, gridN)) return null;
    return { i, j, cell: cellIndex(i, j, gridN) };
}

/** Collect unique cell indices along a line between two cells (inclusive). */
export function cellsAlongLine(
    from: CanvasCellHit,
    to: CanvasCellHit,
    gridN = SPLASH_CONSTANTS.GRID_N
): number[] {
    const cells: number[] = [];
    const dx = to.i - from.i;
    const dy = to.j - from.j;
    const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
    for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const i = Math.round(from.i + dx * t);
        const j = Math.round(from.j + dy * t);
        if (!isInBounds(i, j, gridN)) continue;
        cells.push(cellIndex(i, j, gridN));
    }
    return cells;
}

/** Tracks cells already painted in the current drag so we only emit new ones. */
export function createPaintStrokeTracker() {
    const painted = new Set<number>();
    let lastHit: CanvasCellHit | null = null;

    return {
        begin(hit: CanvasCellHit): number[] {
            painted.clear();
            lastHit = hit;
            painted.add(hit.cell);
            return [hit.cell];
        },

        move(hit: CanvasCellHit): number[] {
            if (!lastHit) return this.begin(hit);
            const along = cellsAlongLine(lastHit, hit);
            lastHit = hit;
            const fresh: number[] = [];
            for (const cell of along) {
                if (painted.has(cell)) continue;
                painted.add(cell);
                fresh.push(cell);
            }
            return fresh;
        },

        end(): void {
            painted.clear();
            lastHit = null;
        },

        get paintedCells(): ReadonlySet<number> {
            return painted;
        }
    };
}

export type PaintStrokeTracker = ReturnType<typeof createPaintStrokeTracker>;
