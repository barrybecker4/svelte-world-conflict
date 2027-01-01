import { describe, expect, it } from 'vitest';
import { pluralize } from './pluralize';

describe('pluralize', () => {
    it('uses the singular noun only for exactly one', () => {
        expect(pluralize(1, 'player')).toBe('1 player');
        expect(pluralize(0, 'player')).toBe('0 players');
        expect(pluralize(4, 'player')).toBe('4 players');
    });

    it('accepts an irregular plural', () => {
        expect(pluralize(1, 'entry', 'entries')).toBe('1 entry');
        expect(pluralize(2, 'entry', 'entries')).toBe('2 entries');
    });
});
