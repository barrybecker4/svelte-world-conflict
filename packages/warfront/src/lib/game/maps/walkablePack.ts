/** Bit-packed walkability: bit 1 = walkable, bit 0 = blocked. Row-major cell order. */

export function packWalkable(cells: ArrayLike<number>): string {
    const byteCount = Math.ceil(cells.length / 8);
    const bytes = new Uint8Array(byteCount);
    for (let i = 0; i < cells.length; i++) {
        if (cells[i]) {
            bytes[i >> 3]! |= 1 << (i & 7);
        }
    }
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]!);
    }
    return btoa(binary);
}

export function unpackWalkable(packed: string, cellCount: number): Uint8Array {
    const binary = atob(packed);
    const grid = new Uint8Array(cellCount);
    for (let i = 0; i < cellCount; i++) {
        const byte = binary.charCodeAt(i >> 3) || 0;
        grid[i] = (byte >> (i & 7)) & 1;
    }
    return grid;
}

/** Accept legacy number[] or packed string; return packed base64. */
export function migrateWalkableToPacked(raw: string | number[], cellCount: number): string {
    if (typeof raw === 'string') {
        return raw;
    }
    if (raw.length !== cellCount) {
        const resized = new Uint8Array(cellCount);
        resized.fill(1);
        for (let i = 0; i < Math.min(raw.length, cellCount); i++) {
            resized[i] = raw[i] ? 1 : 0;
        }
        return packWalkable(resized);
    }
    return packWalkable(raw);
}
