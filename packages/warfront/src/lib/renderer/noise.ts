/** Deterministic PRNG for texture generation (client-side cosmetic only). */
export function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Tileable value-noise sampler on a wrapped lattice. */
export function createTileableNoise(seed: number, gridSize: number): (u: number, v: number) => number {
    const rand = mulberry32(seed);
    const lattice = new Float32Array(gridSize * gridSize);
    for (let i = 0; i < lattice.length; i++) lattice[i] = rand();

    const at = (x: number, y: number) => lattice[((y % gridSize) + gridSize) % gridSize * gridSize + (((x % gridSize) + gridSize) % gridSize)]!;

    const smooth = (t: number) => t * t * (3 - 2 * t);

    return (u: number, v: number) => {
        const x = u * gridSize;
        const y = v * gridSize;
        const x0 = Math.floor(x);
        const y0 = Math.floor(y);
        const fx = smooth(x - x0);
        const fy = smooth(y - y0);
        const a = at(x0, y0);
        const b = at(x0 + 1, y0);
        const c = at(x0, y0 + 1);
        const d = at(x0 + 1, y0 + 1);
        return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    };
}

/** Tileable fractal noise (several octaves of value noise). */
export function createFbmNoise(seed: number, octaves = 4): (u: number, v: number) => number {
    const layers: Array<{ noise: (u: number, v: number) => number; amp: number; freq: number }> = [];
    let totalAmp = 0;
    for (let i = 0; i < octaves; i++) {
        const amp = 1 / 2 ** i;
        totalAmp += amp;
        layers.push({ noise: createTileableNoise(seed + i * 1013, 8 << i), amp, freq: 1 });
    }
    return (u: number, v: number) => {
        let sum = 0;
        for (const layer of layers) {
            sum += layer.noise(u, v) * layer.amp;
        }
        return sum / totalAmp;
    };
}
