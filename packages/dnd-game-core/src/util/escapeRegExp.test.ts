import { describe, expect, it } from 'vitest';
import { escapeRegExp } from './escapeRegExp';

describe('escapeRegExp', () => {
    it('escapes regex metacharacters', () => {
        const raw = 'What (loot*) costs $50?';
        const escaped = escapeRegExp(raw);
        expect(new RegExp(escaped).test(raw)).toBe(true);
        expect(new RegExp(escaped).test('What loot costs')).toBe(false);
    });

    it('leaves plain alphanumeric text unchanged', () => {
        expect(escapeRegExp('Briana')).toBe('Briana');
    });
});
