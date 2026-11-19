import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { cellIndex, isInBounds } from '#lib/mpm/occupancy/index.js';

export interface CanvasCellHit {
    i: number;
    j: number;
    cell: number;
}

/** Map a unit-square pointer (origin top-left) to a grid cell (j from bottom). */
export function cellFromNormalized(
    nx: number,
    ny: number,
    gridN: number = SPLASH_CONSTANTS.GRID_N
): CanvasCellHit | null {
    if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return null;
    const i = Math.floor(nx * gridN);
    const j = Math.floor((1 - ny) * gridN);
    if (!isInBounds(i, j, gridN)) return null;
    return { i, j, cell: cellIndex(i, j, gridN) };
}

/** Map a pointer position on the canvas to a grid cell (i = x, j = y from bottom). */
export function pointerToCell(
    clientX: number,
    clientY: number,
    canvas: HTMLCanvasElement,
    gridN: number = SPLASH_CONSTANTS.GRID_N
): CanvasCellHit | null {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return cellFromNormalized(
        (clientX - rect.left) / rect.width,
        (clientY - rect.top) / rect.height,
        gridN
    );
}

/** Collect unique cell indices along a 4-connected line (inclusive). */
export function cellsAlongLine(
    from: CanvasCellHit,
    to: CanvasCellHit,
    gridN: number = SPLASH_CONSTANTS.GRID_N
): number[] {
    const cells: number[] = [];
    const seen = new Set<number>();
    const addCell = (i: number, j: number) => {
        if (!isInBounds(i, j, gridN)) return;
        const cell = cellIndex(i, j, gridN);
        if (seen.has(cell)) return;
        seen.add(cell);
        cells.push(cell);
    };

    const dx = to.i - from.i;
    const dy = to.j - from.j;
    const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
    let prevI = from.i;
    let prevJ = from.j;
    addCell(prevI, prevJ);
    for (let s = 1; s <= steps; s++) {
        const i = Math.round(from.i + (dx * s) / steps);
        const j = Math.round(from.j + (dy * s) / steps);
        // Diagonal-only steps leave a corner gap that soup leaks through.
        if (i !== prevI && j !== prevJ) addCell(i, prevJ);
        addCell(i, j);
        prevI = i;
        prevJ = j;
    }
    return cells;
}

/**
 * Coalesces high-frequency 1-cell paints without dropping cells.
 * Flush on pointer-up so the last cell of a stroke is not lost.
 */
export function createPaintSendBuffer(intervalMs: number, now: () => number = () => performance.now()) {
    let lastSentAt = Number.NEGATIVE_INFINITY;
    const pending: number[] = [];
    const queued = new Set<number>();

    const takePending = (): number[] | null => {
        if (pending.length === 0) return null;
        lastSentAt = now();
        const batch = pending.splice(0);
        queued.clear();
        return batch;
    };

    return {
        enqueue(cells: number[]): number[] | null {
            for (const cell of cells) {
                if (queued.has(cell)) continue;
                queued.add(cell);
                pending.push(cell);
            }
            if (pending.length === 0) return null;
            if (now() - lastSentAt < intervalMs && pending.length === 1) return null;
            return takePending();
        },

        flush(): number[] | null {
            return takePending();
        },

        reset(): void {
            pending.length = 0;
            queued.clear();
            lastSentAt = Number.NEGATIVE_INFINITY;
        }
    };
}

export type PaintSendBuffer = ReturnType<typeof createPaintSendBuffer>;

/** Tracks cells already painted in the current drag so we only emit new ones. */
export function createPaintStrokeTracker(gridN: number = SPLASH_CONSTANTS.GRID_N) {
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
            const along = cellsAlongLine(lastHit, hit, gridN);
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
