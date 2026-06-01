import { describe, it, expect } from 'vitest';
import {
    DEFAULT_GAME_DIFFICULTY,
    parseGameDifficulty,
    resolveDifficulty
} from './difficulty';

describe('difficulty', () => {
    it('defaults new games to medium', () => {
        expect(DEFAULT_GAME_DIFFICULTY).toBe('medium');
    });

    it('parseGameDifficulty accepts valid values', () => {
        expect(parseGameDifficulty('easy')).toBe('easy');
        expect(parseGameDifficulty('hard')).toBe('hard');
        expect(parseGameDifficulty('invalid')).toBeNull();
    });

    it('resolveDifficulty treats missing field as easy for legacy saves', () => {
        expect(resolveDifficulty({})).toBe('easy');
        expect(resolveDifficulty({ difficulty: 'hard' })).toBe('hard');
    });
});
