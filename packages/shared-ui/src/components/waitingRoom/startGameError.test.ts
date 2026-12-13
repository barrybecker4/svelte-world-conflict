import { describe, expect, it } from 'vitest';
import { formatStartGameError } from './startGameError';

describe('formatStartGameError', () => {
    it('uses the Error message when present', () => {
        expect(formatStartGameError(new Error('Room worker unavailable'))).toBe(
            'Room worker unavailable'
        );
    });

    it('falls back when the failure is not an Error', () => {
        expect(formatStartGameError('boom')).toBe('Failed to start game');
        expect(formatStartGameError(new Error('   '))).toBe('Failed to start game');
    });
});
