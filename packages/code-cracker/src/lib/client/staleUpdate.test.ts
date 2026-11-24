import { describe, expect, it } from 'vitest';
import { isStaleUpdate } from './staleUpdate';

describe('isStaleUpdate', () => {
    it('accepts the first snapshot', () => {
        expect(isStaleUpdate(null, { gameId: 'g', lastUpdateAt: 1 })).toBe(false);
    });

    it('rejects an older snapshot of the same game', () => {
        expect(isStaleUpdate({ gameId: 'g', lastUpdateAt: 5 }, { gameId: 'g', lastUpdateAt: 4 })).toBe(true);
    });

    it('accepts equal or newer snapshots', () => {
        const current = { gameId: 'g', lastUpdateAt: 5 };
        expect(isStaleUpdate(current, { gameId: 'g', lastUpdateAt: 5 })).toBe(false);
        expect(isStaleUpdate(current, { gameId: 'g', lastUpdateAt: 6 })).toBe(false);
    });

    it('accepts a different game (rematch)', () => {
        expect(isStaleUpdate({ gameId: 'g', lastUpdateAt: 5 }, { gameId: 'h', lastUpdateAt: 1 })).toBe(false);
    });
});
