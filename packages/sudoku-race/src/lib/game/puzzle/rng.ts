import { mulberry32, shuffleInPlace } from 'multiplayer-framework/shared';

export { mulberry32 };

export function shuffle<T>(arr: T[], rng: () => number): T[] {
    return shuffleInPlace(arr, rng);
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
