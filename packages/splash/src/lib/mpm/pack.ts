/**
 * Compact particle soup for the wire: 4 bytes per particle
 * x: 12 bits, y: 12 bits, color: 2 bits, reserved: 6 bits.
 */

export function packParticleSoup(
    count: number,
    posX: Float32Array,
    posY: Float32Array,
    color: Uint8Array
): Uint8Array {
    const out = new Uint8Array(count * 4);
    const view = new DataView(out.buffer);
    for (let i = 0; i < count; i++) {
        const x = Math.max(0, Math.min(1, posX[i]!));
        const y = Math.max(0, Math.min(1, posY[i]!));
        const xi = Math.min(4095, Math.round(x * 4095));
        const yi = Math.min(4095, Math.round(y * 4095));
        const c = color[i]! & 0x3;
        const packed = (xi << 20) | (yi << 8) | (c << 6);
        view.setUint32(i * 4, packed, false);
    }
    return out;
}

export function unpackParticleSoup(packed: Uint8Array): {
    count: number;
    x: Float32Array;
    y: Float32Array;
    color: Uint8Array;
} {
    const count = (packed.length / 4) | 0;
    const x = new Float32Array(count);
    const y = new Float32Array(count);
    const color = new Uint8Array(count);
    const view = new DataView(packed.buffer, packed.byteOffset, packed.byteLength);
    for (let i = 0; i < count; i++) {
        const word = view.getUint32(i * 4, false);
        const xi = (word >>> 20) & 0xfff;
        const yi = (word >>> 8) & 0xfff;
        const c = (word >>> 6) & 0x3;
        x[i] = xi / 4095;
        y[i] = yi / 4095;
        color[i] = c;
    }
    return { count, x, y, color };
}

export function packSoupBase64(
    count: number,
    posX: Float32Array,
    posY: Float32Array,
    color: Uint8Array
): string {
    const bytes = packParticleSoup(count, posX, posY, color);
    return uint8ToBase64(bytes);
}

export function unpackSoupBase64(b64: string): ReturnType<typeof unpackParticleSoup> {
    return unpackParticleSoup(base64ToUint8(b64));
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
