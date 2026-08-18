/** Occupancy grid helpers for Splash structures. */

export function cellIndex(i: number, j: number, n: number): number {
    return i + j * n;
}

export function isInBounds(i: number, j: number, n: number): boolean {
    return i >= 0 && j >= 0 && i < n && j < n;
}

/** Top + left + right gutters are reserved (unbuildable). Bottom is paintable except hole mouths. */
export function isInGutter(
    i: number,
    j: number,
    n: number,
    sideGutter: number,
    topGutter = sideGutter
): boolean {
    return j >= n - topGutter || i < sideGutter || i >= n - sideGutter;
}

export function isHoleMouth(
    i: number,
    j: number,
    holeCenters: readonly number[],
    holeRadius: number,
    n: number
): boolean {
    if (j > holeRadius + 1) return false;
    for (const cx of holeCenters) {
        const di = i - cx;
        if (di * di <= holeRadius * holeRadius && j <= holeRadius) return true;
    }
    void n;
    return false;
}

/** Spigot nozzle cells in the top gutter (also covered by `isInGutter`). */
export function isSpigotMouth(
    i: number,
    j: number,
    n: number,
    topGutter: number,
    spigotCenters: readonly number[],
    spigotHalfWidth: number
): boolean {
    if (j < n - topGutter) return false;
    for (const cx of spigotCenters) {
        if (Math.abs(i - cx) <= spigotHalfWidth) return true;
    }
    return false;
}

export function canPaintCell(
    i: number,
    j: number,
    n: number,
    sideGutter: number,
    holeCenters: readonly number[],
    holeRadius: number,
    spigotHalfWidth = 2,
    topGutter = sideGutter
): boolean {
    if (!isInBounds(i, j, n)) return false;
    if (isInGutter(i, j, n, sideGutter, topGutter)) return false;
    if (isHoleMouth(i, j, holeCenters, holeRadius, n)) return false;
    if (isSpigotMouth(i, j, n, topGutter, holeCenters, spigotHalfWidth)) return false;
    return true;
}

export function createEmptyOccupancy(n: number): Uint8Array {
    return new Uint8Array(n * n);
}

/** Evenly spaced hole/spigot columns inside the side gutters. */
export function holeCentersForColors(colorCount: number, n: number, gutterCells: number): number[] {
    const usable = n - 2 * gutterCells;
    const centers: number[] = [];
    for (let c = 0; c < colorCount; c++) {
        const t = (c + 0.5) / Math.max(1, colorCount);
        const i = Math.round(gutterCells + t * usable);
        centers.push(Math.max(gutterCells, Math.min(n - 1 - gutterCells, i)));
    }
    return centers;
}

/**
 * True if the segment in continuous grid space (x right, y up) enters an
 * occupied cell. The start cell is ignored so particles flush against a wall
 * still splat onto their own cell.
 */
export function occupancyBlocksSegment(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    occ: Uint8Array,
    n: number
): boolean {
    const i1 = clampCell(Math.floor(x1), n);
    const j1 = clampCell(Math.floor(y1), n);
    if (occ[cellIndex(i1, j1, n)] === 1) return true;

    let i = clampCell(Math.floor(x0), n);
    let j = clampCell(Math.floor(y0), n);
    if (i === i1 && j === j1) return false;

    const dx = x1 - x0;
    const dy = y1 - y0;
    const stepI = dx > 0 ? 1 : dx < 0 ? -1 : 0;
    const stepJ = dy > 0 ? 1 : dy < 0 ? -1 : 0;
    const invDx = dx === 0 ? Infinity : 1 / Math.abs(dx);
    const invDy = dy === 0 ? Infinity : 1 / Math.abs(dy);
    let tMaxI = stepI === 0 ? Infinity : (stepI > 0 ? i + 1 - x0 : x0 - i) * invDx;
    let tMaxJ = stepJ === 0 ? Infinity : (stepJ > 0 ? j + 1 - y0 : y0 - j) * invDy;

    for (let k = 0; k < n + n; k++) {
        if (tMaxI < tMaxJ) {
            i += stepI;
            tMaxI += invDx;
        } else {
            j += stepJ;
            tMaxJ += invDy;
        }
        if (i < 0 || j < 0 || i >= n || j >= n) return true;
        if (occ[cellIndex(i, j, n)] === 1) return true;
        if (i === i1 && j === j1) return false;
    }
    return false;
}

function clampCell(v: number, n: number): number {
    if (v < 0) return 0;
    if (v >= n) return n - 1;
    return v;
}

/** Pack occupancy to a compact base64 bitset for snapshots. */
export function packOccupancyBase64(occ: Uint8Array): string {
    const bytes = new Uint8Array(Math.ceil(occ.length / 8));
    for (let i = 0; i < occ.length; i++) {
        if (occ[i]) bytes[i >> 3]! |= 1 << (i & 7);
    }
    return uint8ToBase64(bytes);
}

export function unpackOccupancyBase64(b64: string, n: number): Uint8Array {
    const occ = createEmptyOccupancy(n);
    const bytes = base64ToUint8(b64);
    for (let i = 0; i < occ.length; i++) {
        if (bytes[i >> 3]! & (1 << (i & 7))) occ[i] = 1;
    }
    return occ;
}

function uint8ToBase64(bytes: Uint8Array): string {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
    if (typeof btoa === 'function') return btoa(binary);
    return Buffer.from(bytes).toString('base64');
}

function base64ToUint8(b64: string): Uint8Array {
    if (typeof atob === 'function') {
        const binary = atob(b64);
        const out = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
        return out;
    }
    return new Uint8Array(Buffer.from(b64, 'base64'));
}
