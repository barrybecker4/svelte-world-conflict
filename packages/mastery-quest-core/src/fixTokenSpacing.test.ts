import { describe, expect, it } from 'vitest';
import { fixTokenSpacing } from './fixTokenSpacing';

describe('fixTokenSpacing', () => {
    it('inserts space between letters and digits', () => {
        expect(fixTokenSpacing('what is4 + 2?')).toBe('what is 4 + 2?');
    });

    it('inserts space after binary operators before digits', () => {
        expect(fixTokenSpacing('8 -3?')).toBe('8 - 3?');
    });

    it('is idempotent so stream and commit stay identical', () => {
        const once = fixTokenSpacing('What is2^3 times2^4?');
        expect(fixTokenSpacing(once)).toBe(once);
    });
});
