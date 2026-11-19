/** Minimal typings for the Workers-safe vendored seedrandom ARC4 build. */
export interface PRNG {
    (): number;
    double(): number;
    int32(): number;
    quick(): number;
    state(): unknown;
}

export interface SeedRandomOptions {
    /** Pass `true` to enable state(), or a prior state object to restore. */
    state?: boolean | unknown;
    entropy?: boolean;
}

interface SeedRandom {
    (seed?: string, options?: SeedRandomOptions): PRNG;
}

declare const seedrandom: SeedRandom;
export default seedrandom;
