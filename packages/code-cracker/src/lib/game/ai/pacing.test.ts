import { describe, expect, it } from 'vitest';
import { createInitialCodeCracker } from '../logic';
import type { AiDifficulty, GameRecord, GuesserBoard, ScoredGuess } from '../types';
import { aiMayGuessNow } from './pacing';

const scored = (n: number): ScoredGuess[] =>
    Array.from({ length: n }, (_, i) => ({
        pegs: [i, 0, 0, 0],
        counts: { black: 0, white: 0 },
        pegMarks: ['none', 'none', 'none', 'none'],
        scoredAt: i
    }));

function board(slotIndex: number, guesses: number, extra: Partial<GuesserBoard> = {}): GuesserBoard {
    return { slotIndex, guesses: scored(guesses), pending: null, status: 'active', ...extra };
}

function game(aiDifficulty: AiDifficulty, boards: GuesserBoard[]): GameRecord {
    return {
        gameId: 'g',
        status: 'ACTIVE',
        players: [
            { slotIndex: 0, name: 'Master', color: '#f00', isAI: false, role: 'master' },
            { slotIndex: 1, name: 'Ada', color: '#0f0', isAI: false, role: 'guesser' },
            { slotIndex: 2, name: 'Bo', color: '#00f', isAI: false, role: 'guesser' },
            { slotIndex: 3, name: 'AI', color: '#ff0', isAI: true, role: 'guesser', aiDifficulty }
        ],
        codeCracker: { ...createInitialCodeCracker({ positions: 4 }, [1, 2, 3]), boards },
        createdAt: 0,
        lastMoveAt: 0,
        lastUpdateAt: 0,
        hostSlotIndex: 0,
        masterSlotIndex: 0
    };
}

describe('aiMayGuessNow', () => {
    it('lets an Easy AI make the first guess straight away', () => {
        expect(aiMayGuessNow(game('easy', [board(1, 0), board(2, 0), board(3, 0)]), 3)).toBe(true);
    });

    it('holds an Easy AI one guess ahead of the slowest human', () => {
        expect(aiMayGuessNow(game('easy', [board(1, 3), board(2, 0), board(3, 1)]), 3)).toBe(false);
    });

    it('counts a human pending guess as used', () => {
        const pending = { pegs: [0, 1, 2, 3], submittedAt: 0, scoreDeadlineAt: 1 };
        const g = game('easy', [board(1, 1), board(2, 0, { pending, status: 'waiting_score' }), board(3, 1)]);
        expect(aiMayGuessNow(g, 3)).toBe(true);
    });

    it('reads redacted progress for boards this viewer cannot see', () => {
        const redacted = board(1, 0, { progress: { guessCount: 2, last: null } });
        expect(aiMayGuessNow(game('easy', [redacted, board(2, 3), board(3, 2)]), 3)).toBe(true);
        expect(aiMayGuessNow(game('easy', [redacted, board(2, 3), board(3, 3)]), 3)).toBe(false);
    });

    it('ignores humans who are out of the match', () => {
        const g = game('easy', [board(1, 2), board(2, 0, { status: 'eliminated' }), board(3, 2)]);
        expect(aiMayGuessNow(g, 3)).toBe(true);
    });

    it('does not pace Medium or Hard AI', () => {
        expect(aiMayGuessNow(game('medium', [board(1, 0), board(2, 0), board(3, 5)]), 3)).toBe(true);
        expect(aiMayGuessNow(game('hard', [board(1, 0), board(2, 0), board(3, 5)]), 3)).toBe(true);
    });
});
