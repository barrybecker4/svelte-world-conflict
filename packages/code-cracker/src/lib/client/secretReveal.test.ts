import { describe, expect, it } from 'vitest';
import { shouldForceRevealSecret } from './secretReveal.js';

describe('shouldForceRevealSecret', () => {
    it('is true when completed with a cracked winner', () => {
        expect(shouldForceRevealSecret({ status: 'COMPLETED', noWinner: false })).toBe(true);
    });

    it('is false when completed with no winner', () => {
        expect(shouldForceRevealSecret({ status: 'COMPLETED', noWinner: true })).toBe(false);
    });

    it('is false while active or waiting', () => {
        expect(shouldForceRevealSecret({ status: 'ACTIVE', noWinner: false })).toBe(false);
        expect(shouldForceRevealSecret({ status: 'WAITING', noWinner: false })).toBe(false);
    });
});
