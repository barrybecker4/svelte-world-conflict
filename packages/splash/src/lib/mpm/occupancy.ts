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
