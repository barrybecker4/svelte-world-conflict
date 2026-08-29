import { describe, expect, it } from 'vitest';
import {
    ALL_AI_DIFFICULTIES,
    isAiDifficulty,
    isRegisteredOnlyDifficulty,
    normalizeAiDifficulty,
    PUBLIC_AI_DIFFICULTIES
} from './aiDifficulty';

describe('aiDifficulty', () => {
    it('lists public difficulties without expert', () => {
        expect(PUBLIC_AI_DIFFICULTIES).toEqual(['easy', 'medium', 'hard']);
        expect(ALL_AI_DIFFICULTIES).toContain('expert');
    });

    it('isAiDifficulty accepts allowlisted values only', () => {
        expect(isAiDifficulty('hard')).toBe(true);
        expect(isAiDifficulty('expert')).toBe(true);
        expect(isAiDifficulty('nightmare')).toBe(false);
        expect(isAiDifficulty(null)).toBe(false);
    });

    it('isRegisteredOnlyDifficulty gates expert', () => {
        expect(isRegisteredOnlyDifficulty('expert')).toBe(true);
        expect(isRegisteredOnlyDifficulty('hard')).toBe(false);
    });

    it('normalizeAiDifficulty falls back for unknown values', () => {
        expect(normalizeAiDifficulty('medium')).toBe('medium');
        expect(normalizeAiDifficulty('nope', 'easy')).toBe('easy');
    });
});
