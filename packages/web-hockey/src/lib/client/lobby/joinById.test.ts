import { describe, expect, it } from 'vitest';
import { describeJoinFailure, normalizeJoinGameId } from './joinById';

describe('join by game id (#481)', () => {
    it('normalizes whitespace and capitalization from mobile keyboards', () => {
        expect(normalizeJoinGameId('  Wh-FFDA68A734D6 ')).toBe('wh-ffda68a734d6');
    });

    it('explains a missing game', () => {
        expect(describeJoinFailure('wh-x', new Error('Game not found'))).toBe(
            'No game found with ID "wh-x". Check the ID and try again.'
        );
    });

    it('surfaces other failures instead of failing silently', () => {
        expect(describeJoinFailure('wh-x', new Error('Network error'))).toBe(
            'Could not join "wh-x": Network error'
        );
        expect(describeJoinFailure('wh-x', 'boom')).toBe(
            'Could not join "wh-x". Please try again.'
        );
    });
});
