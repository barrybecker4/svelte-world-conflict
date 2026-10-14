/** Fisher–Yates shuffle in place using a [0, 1) RNG. */
export function shuffleInPlace<T>(arr: T[], rng: () => number): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [arr[i], arr[j]] = [arr[j]!, arr[i]!];
    }
    return arr;
}

/** Fisher–Yates shuffle into a new array. */
export function shuffleCopy<T>(items: T[], rng: () => number): T[] {
    return shuffleInPlace([...items], rng);
}
