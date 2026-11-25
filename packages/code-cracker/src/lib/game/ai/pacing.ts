import type { GameRecord, GuesserBoard } from '../types';

/** How many guesses an Easy AI may be ahead of the slowest human guesser still playing. */
export const EASY_AI_MAX_LEAD = 1;

/** Scored + pending guesses; works on boards redacted to `progress` for another viewer. */
function guessesUsed(board: GuesserBoard): number {
    const pending = board.pending !== null || board.status === 'waiting_score' ? 1 : 0;
    return (board.progress?.guessCount ?? board.guesses.length) + pending;
}

/**
 * Easy AI guessers wait for humans: they never get more than EASY_AI_MAX_LEAD guesses ahead of the
 * slowest human guesser who is still playing. Other difficulties, and games without such a human,
 * are not paced.
 */
export function aiMayGuessNow(game: GameRecord, aiSlot: number): boolean {
    const ai = game.players.find(p => p.slotIndex === aiSlot);
    if (!ai?.isAI || (ai.aiDifficulty ?? 'medium') !== 'easy') return true;

    const aiBoard = game.codeCracker.boards.find(b => b.slotIndex === aiSlot);
    if (!aiBoard) return false;

    const humanSlots = new Set(game.players.filter(p => p.role === 'guesser' && !p.isAI).map(p => p.slotIndex));
    const humanCounts = game.codeCracker.boards
        .filter(b => humanSlots.has(b.slotIndex) && (b.status === 'active' || b.status === 'waiting_score'))
        .map(guessesUsed);
    if (humanCounts.length === 0) return true;

    return guessesUsed(aiBoard) < Math.min(...humanCounts) + EASY_AI_MAX_LEAD;
}
