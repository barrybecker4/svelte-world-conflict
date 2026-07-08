import { describe, expect, it } from 'vitest';
import { findDuplicatePlayerName, validatePlayerNameNotDuplicate } from './validation';

describe('findDuplicatePlayerName', () => {
    it('matches case-insensitively with trim', () => {
        const players = [{ name: ' Alice ' }];
        expect(findDuplicatePlayerName('alice', players)).toEqual(players[0]);
        expect(findDuplicatePlayerName('  ALICE', players)).toEqual(players[0]);
    });

    it('returns undefined when no duplicate', () => {
        expect(findDuplicatePlayerName('Bob', [{ name: 'Alice' }])).toBeUndefined();
    });
});

describe('validatePlayerNameNotDuplicate', () => {
    it('rejects empty or whitespace-only names', () => {
        expect(validatePlayerNameNotDuplicate('', [])).toEqual({
            valid: false,
            error: 'Player name is required'
        });
        expect(validatePlayerNameNotDuplicate('   ', [])).toEqual({
            valid: false,
            error: 'Player name is required'
        });
    });

    it('rejects duplicate names', () => {
        const result = validatePlayerNameNotDuplicate('alice', [{ name: 'Alice' }]);
        expect(result).toEqual({
            valid: false,
            error: 'Player name "alice" is already taken'
        });
    });

    it('accepts a unique trimmed name', () => {
        expect(validatePlayerNameNotDuplicate('  Bob  ', [{ name: 'Alice' }])).toEqual({ valid: true });
    });
});
