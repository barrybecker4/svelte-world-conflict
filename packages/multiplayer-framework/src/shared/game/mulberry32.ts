/**
 * Lightweight deterministic PRNGs (mulberry32) without seedrandom.
 * Prefer RandomNumberGenerator when you need serializable ARC4 seedrandom state.
 */

/** Classic mulberry32 from a numeric seed → () => [0, 1). */
export function mulberry32(seed: number): () => number {
    let t = seed >>> 0;
    return () => {
        t += 0x6d2b79f5;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * One mulberry32 step for mutable numeric counters (e.g. Splash rngState).
 * Equivalent to advancing `mulberry32` once from the prior seed (same `+=` storage).
 */
export function advanceMulberry32(state: number): { state: number; value: number } {
    const next = state + 0x6d2b79f5;
    let t = next;
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return { state: next, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
}

export function hashString(input: string): number {
    let h = 1779033703 ^ input.length;
    for (let i = 0; i < input.length; i++) {
        h = Math.imul(h ^ input.charCodeAt(i), 3432918353);
        h = (h << 13) | (h >>> 19);
    }
    return h >>> 0;
}

/** String-seeded PRNG matching the dnd-game-core levelSeed contract. */
export function createSeededRng(seed: string): () => number {
    let h = hashString(seed);
    return () => {
        h = Math.imul(h ^ (h >>> 15), h | 1);
        h ^= h + Math.imul(h ^ (h >>> 7), h | 61);
        return ((h ^ (h >>> 14)) >>> 0) / 4294967296;
    };
}
