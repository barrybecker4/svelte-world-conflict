import { describe, expect, it } from 'vitest';
import { describeJoinFailure, normalizeJoinGameId } from './joinById';

describe('join by game id (#272)', () => {
    it('normalizes whitespace and capitalization from mobile keyboards', () => {
        expect(normalizeJoinGameId('  Tb-3F9a0c1d2e4b ')).toBe('tb-3f9a0c1d2e4b');
    });

    it('explains a missing game', () => {
        expect(describeJoinFailure('tb-x', new Error('Game not found'))).toBe(
            'No game found with ID "tb-x". Check the ID and try again.'
        );
    });

    it('surfaces other failures instead of failing silently', () => {
        expect(describeJoinFailure('tb-x', new Error('Network error'))).toBe('Could not join "tb-x": Network error');
        expect(describeJoinFailure('tb-x', 'boom')).toBe('Could not join "tb-x". Please try again.');
    });
});
