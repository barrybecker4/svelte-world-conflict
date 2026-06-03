import { describe, expect, it } from 'vitest';
import { UNKNOWN_INITIALS, characterInitials } from './characterInitials';

describe('characterInitials', () => {
    it('returns the first letter when given a single name', () => {
        expect(characterInitials('Aldric')).toBe('A');
    });

    it('returns up to two initials, uppercased', () => {
        expect(characterInitials('aldric stormblade')).toBe('AS');
    });

    it('caps at two initials for longer names', () => {
        expect(characterInitials('Aldric the Bold of Glen')).toBe('AT');
    });

    it('handles collapsing whitespace', () => {
        expect(characterInitials('  brienne   tarth  ')).toBe('BT');
    });

    it('falls back to the unknown glyph when empty', () => {
        expect(characterInitials('')).toBe(UNKNOWN_INITIALS);
        expect(characterInitials('   ')).toBe(UNKNOWN_INITIALS);
    });
});
