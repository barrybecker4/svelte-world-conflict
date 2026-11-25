import type { GuesserBoard, ScoredGuess } from '#lib/game/types.js';

export function resolvePositions(
    positionsProp: number | undefined,
    board: GuesserBoard
): number {
    return positionsProp ?? board.pending?.pegs.length ?? board.guesses[0]?.pegs.length ?? 4;
}

export function usedGuessSlots(board: GuesserBoard): number {
    return board.guesses.length + (board.pending ? 1 : 0);
}

export function guessesRemaining(maxGuesses: number, used: number): number {
    return Math.max(0, maxGuesses - used);
}

export function numberedGuessRows(
    guesses: ScoredGuess[]
): { g: ScoredGuess; num: number }[] {
    return [...guesses].map((g, idx) => ({ g, num: idx + 1 })).reverse();
}
