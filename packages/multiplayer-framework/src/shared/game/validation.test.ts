import { describe, expect, it } from 'vitest';
import {
    findDuplicatePlayerName,
    PLAYER_NAME_MAX_LENGTH,
    validatePlayerNameLength,
    validatePlayerNameNotDuplicate
} from './validation';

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

describe('validatePlayerNameLength', () => {
    it('rejects empty or whitespace-only names', () => {
        expect(validatePlayerNameLength('')).toEqual({
            valid: false,
            error: 'Player name is required'
        });
        expect(validatePlayerNameLength('   ')).toEqual({
            valid: false,
            error: 'Player name is required'
        });
    });

    it(`rejects names longer than ${PLAYER_NAME_MAX_LENGTH} characters`, () => {
        const tooLong = 'a'.repeat(PLAYER_NAME_MAX_LENGTH + 1);
        expect(validatePlayerNameLength(tooLong)).toEqual({
            valid: false,
            error: `Player name must be ${PLAYER_NAME_MAX_LENGTH} characters or fewer`
        });
    });

    it(`accepts names up to ${PLAYER_NAME_MAX_LENGTH} characters`, () => {
        expect(validatePlayerNameLength('a'.repeat(PLAYER_NAME_MAX_LENGTH))).toEqual({ valid: true });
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

    it(`rejects names longer than ${PLAYER_NAME_MAX_LENGTH} characters`, () => {
        const tooLong = 'a'.repeat(PLAYER_NAME_MAX_LENGTH + 1);
        expect(validatePlayerNameNotDuplicate(tooLong, [])).toEqual({
            valid: false,
            error: `Player name must be ${PLAYER_NAME_MAX_LENGTH} characters or fewer`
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
