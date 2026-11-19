import type { BarricadeState } from '#lib/game/types.js';

export function shouldCelebrateLiveWin(input: {
    phase: string;
    previous: BarricadeState | null;
    next: BarricadeState;
    showResult: boolean;
    resultDismissed: boolean;
}): boolean {
    const { phase, previous, next, showResult, resultDismissed } = input;
    if (next.winner === null || resultDismissed) return false;
    const newlyWon = previous === null || previous.winner === null;
    if (newlyWon && phase === 'playing') return true;
    if (!showResult && (phase === 'playing' || phase === 'completed')) return true;
    return false;
}
