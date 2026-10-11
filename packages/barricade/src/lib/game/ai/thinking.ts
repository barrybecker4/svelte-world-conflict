/**
 * How full the thinking bar should be.
 * Preparing creeps toward 15%. Each root move then fills an equal slice of the rest,
 * creeping inside that slice so the bar keeps moving during a long branch.
 */
export function aiThinkingFraction(
    phase: 'preparing' | 'searching',
    steps: number,
    rootIndex: number,
    rootCount: number
): number {
    if (phase === 'preparing') {
        return 0.15 * (1 - 1 / (1 + steps / 24));
    }
    const count = Math.max(1, rootCount);
    const slice = 0.85 / count;
    const creep = 1 - 1 / (1 + steps / 20);
    return Math.min(0.99, 0.15 + rootIndex * slice + creep * slice);
}

function yieldToPaint(): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, 0));
}

export { yieldToPaint };
