export function mulberry32(seed: number): () => number {
    let t = seed >>> 0;
    return () => {
        t += 0x6d2b79f5;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}

export function shuffle<T>(arr: T[], rng: () => number): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [arr[i], arr[j]] = [arr[j]!, arr[i]!];
    }
    return arr;
}

export function shufflePositions(len: number, seed: number): [number, number][] {
    const positions: [number, number][] = [];
    for (let r = 0; r < len; r++) {
        for (let c = 0; c < len; c++) {
            positions.push([r, c]);
        }
    }
    return shuffle(positions, mulberry32(seed));
}
