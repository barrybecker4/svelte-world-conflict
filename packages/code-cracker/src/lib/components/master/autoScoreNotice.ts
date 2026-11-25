import type { GuesserBoard } from '#lib/game/types.js';

/** Pending deadlines seen last update, keyed by guesser slot. */
export type PendingDeadlines = Map<number, number>;

/** Grace for clock skew between this browser and the server that applied the auto-score. */
const DEADLINE_GRACE_MS = 1000;

/**
 * Compare boards with the deadlines seen last time: a guess that left `pending` at or after its
 * deadline was auto-scored (an earlier one was scored by hand).
 */
export function detectAutoScored(
    previous: PendingDeadlines,
    boards: GuesserBoard[],
    now: number
): { autoScored: number[]; next: PendingDeadlines } {
    const next: PendingDeadlines = new Map();
    const autoScored: number[] = [];
    for (const board of boards) {
        if (board.pending) {
            next.set(board.slotIndex, board.pending.scoreDeadlineAt);
            continue;
        }
        const deadline = previous.get(board.slotIndex);
        if (deadline !== undefined && now >= deadline - DEADLINE_GRACE_MS) autoScored.push(board.slotIndex);
    }
    return { autoScored, next };
}

export function autoScoreCountdownText(secondsLeft: number): string {
    return secondsLeft > 0 ? `auto-scores in ${secondsLeft}s` : 'auto-scoring…';
}
