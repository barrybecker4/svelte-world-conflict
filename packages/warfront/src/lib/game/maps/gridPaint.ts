import { cellCenterX, cellCenterY, worldToCol, worldToRow } from '#lib/game/maps/grid.js';

type PaintableGrid = ArrayLike<number> & { [n: number]: number };

/** Mark all cells whose center lies within the circle as blocked (0) or walkable (1). */
export function paintCircle(
    walkable: PaintableGrid,
    cols: number,
    rows: number,
    cx: number,
    cy: number,
    radius: number,
    value: 0 | 1
): void {
    const minCol = Math.max(0, worldToCol(cx - radius));
    const maxCol = Math.min(cols - 1, worldToCol(cx + radius));
    const minRow = Math.max(0, worldToRow(cy - radius));
    const maxRow = Math.min(rows - 1, worldToRow(cy + radius));
    const r2 = radius * radius;
    for (let row = minRow; row <= maxRow; row++) {
        for (let col = minCol; col <= maxCol; col++) {
            const dx = cellCenterX(col) - cx;
            const dy = cellCenterY(row) - cy;
            if (dx * dx + dy * dy <= r2) {
                walkable[row * cols + col] = value;
            }
        }
    }
}

/** Mark all cells whose center lies within the rect as blocked (0) or walkable (1). */
export function paintRect(
    walkable: PaintableGrid,
    cols: number,
    rows: number,
    x: number,
    y: number,
    w: number,
    h: number,
    value: 0 | 1
): void {
    const minCol = Math.max(0, worldToCol(x));
    const maxCol = Math.min(cols - 1, worldToCol(x + w));
    const minRow = Math.max(0, worldToRow(y));
    const maxRow = Math.min(rows - 1, worldToRow(y + h));
    for (let row = minRow; row <= maxRow; row++) {
        for (let col = minCol; col <= maxCol; col++) {
            const ccx = cellCenterX(col);
            const ccy = cellCenterY(row);
            if (ccx >= x && ccx <= x + w && ccy >= y && ccy <= y + h) {
                walkable[row * cols + col] = value;
            }
        }
    }
}

/**
 * Paint cells within `halfWidth` of the segment (ax,ay)→(bx,by), including rounded ends.
 * Used for river spokes.
 */
export function paintCapsule(
    grid: PaintableGrid,
    cols: number,
    rows: number,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    halfWidth: number,
    value: 0 | 1
): void {
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const pad = halfWidth;
    const minCol = Math.max(0, worldToCol(Math.min(ax, bx) - pad));
    const maxCol = Math.min(cols - 1, worldToCol(Math.max(ax, bx) + pad));
    const minRow = Math.max(0, worldToRow(Math.min(ay, by) - pad));
    const maxRow = Math.min(rows - 1, worldToRow(Math.max(ay, by) + pad));
    const hw2 = halfWidth * halfWidth;

    for (let row = minRow; row <= maxRow; row++) {
        for (let col = minCol; col <= maxCol; col++) {
            const px = cellCenterX(col);
            const py = cellCenterY(row);
            let dist2: number;
            if (len2 < 1e-6) {
                const ex = px - ax;
                const ey = py - ay;
                dist2 = ex * ex + ey * ey;
            } else {
                let t = ((px - ax) * dx + (py - ay) * dy) / len2;
                t = Math.max(0, Math.min(1, t));
                const cx = ax + t * dx;
                const cy = ay + t * dy;
                const ex = px - cx;
                const ey = py - cy;
                dist2 = ex * ex + ey * ey;
            }
            if (dist2 <= hw2) {
                grid[row * cols + col] = value;
            }
        }
    }
}

/**
 * Paint an oriented rectangle centered at (cx, cy). `angle` is the long-axis direction
 * in radians; no rounded ends (unlike {@link paintCapsule}).
 */
export function paintOrientedRect(
    grid: PaintableGrid,
    cols: number,
    rows: number,
    cx: number,
    cy: number,
    halfAlong: number,
    halfAcross: number,
    angle: number,
    value: 0 | 1
): void {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const pad = Math.hypot(halfAlong, halfAcross);
    const minCol = Math.max(0, worldToCol(cx - pad));
    const maxCol = Math.min(cols - 1, worldToCol(cx + pad));
    const minRow = Math.max(0, worldToRow(cy - pad));
    const maxRow = Math.min(rows - 1, worldToRow(cy + pad));

    for (let row = minRow; row <= maxRow; row++) {
        for (let col = minCol; col <= maxCol; col++) {
            const dx = cellCenterX(col) - cx;
            const dy = cellCenterY(row) - cy;
            const localAlong = dx * c + dy * s;
            const localAcross = -dx * s + dy * c;
            if (Math.abs(localAlong) <= halfAlong && Math.abs(localAcross) <= halfAcross) {
                grid[row * cols + col] = value;
            }
        }
    }
}
