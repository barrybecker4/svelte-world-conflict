import { isPerfectScore } from '#lib/game/scoring.js';
import type { ScoreCounts } from '#lib/game/types.js';

/** Winning guess row: all pegs correct color and position. */
export function isCrackedGuess(counts: ScoreCounts, positions: number): boolean {
    return isPerfectScore(counts, positions);
}

/**
 * Short celebration pulse when the viewer observes a cracked win live
 * (not on cold load of an already-completed game).
 */
export function shouldCelebrateCrack(input: {
    previousStatus: string | null;
    status: string;
    noWinner: boolean;
    winnerSlotIndex: number | null;
}): boolean {
    return (
        input.previousStatus === 'ACTIVE' &&
        input.status === 'COMPLETED' &&
        !input.noWinner &&
        input.winnerSlotIndex != null
    );
}
