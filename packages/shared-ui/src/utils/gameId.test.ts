import { describe, expect, it } from 'vitest';
import { generateShortGameId } from './gameId';

describe('generateShortGameId', () => {
    it('returns 12 hex chars without prefix', () => {
        expect(generateShortGameId()).toMatch(/^[a-f0-9]{12}$/);
    });

    it('returns prefix plus 12 hex chars', () => {
        expect(generateShortGameId('wc')).toMatch(/^wc-[a-f0-9]{12}$/);
        expect(generateShortGameId('dnd')).toMatch(/^dnd-[a-f0-9]{12}$/);
    });

    it('generates unique ids', () => {
        const ids = new Set(Array.from({ length: 20 }, () => generateShortGameId('ttt')));
        expect(ids.size).toBe(20);
    });
});
