/** Deterministic PRNG (mulberry32). All scheme/attacker randomness must flow through this. */
export class SeededRandom {
    private state: number;

    constructor(seed: number) {
        this.state = seed >>> 0;
    }

    next(): number {
        this.state = (this.state + 0x6d2b79f5) >>> 0;
        let nextValue = this.state;
        nextValue = Math.imul(nextValue ^ (nextValue >>> 15), nextValue | 1);
        nextValue ^= nextValue + Math.imul(nextValue ^ (nextValue >>> 7), nextValue | 61);
        return ((nextValue ^ (nextValue >>> 14)) >>> 0) / 4294967296;
    }

    nextInt(maxExclusive: number): number {
        if (maxExclusive <= 0) return 0;
        return Math.floor(this.next() * maxExclusive);
    }

    pick<T>(items: readonly T[]): T {
        const index = this.nextInt(items.length);
        return items[index]!;
    }

    clone(): SeededRandom {
        return new SeededRandom(this.state);
    }
}
