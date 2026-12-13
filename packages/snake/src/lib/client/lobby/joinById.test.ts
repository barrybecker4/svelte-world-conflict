import { describe, expect, it } from 'vitest';
import { describeJoinFailure, normalizeJoinGameId } from './joinById';

describe('join by game id (#481)', () => {
    it('normalizes whitespace and capitalization from mobile keyboards', () => {
        expect(normalizeJoinGameId('  Sn-3F9a0c1d2e4b ')).toBe('sn-3f9a0c1d2e4b');
    });

    it('explains a missing game', () => {
        expect(describeJoinFailure('sn-x', new Error('Game not found'))).toBe(
            'No game found with ID "sn-x". Check the ID and try again.'
        );
    });

    it('surfaces other failures instead of failing silently', () => {
        expect(describeJoinFailure('sn-x', new Error('Network error'))).toBe(
            'Could not join "sn-x": Network error'
        );
        expect(describeJoinFailure('sn-x', 'boom')).toBe(
            'Could not join "sn-x". Please try again.'
        );
    });
});
