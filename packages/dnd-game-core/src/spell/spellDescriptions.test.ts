import { describe, expect, it } from 'vitest';
import { spellExplanation } from './spellDescriptions';

describe('spellExplanation', () => {
    it('returns description by spell id', () => {
        const text = spellExplanation({ id: 'fire-bolt', name: 'Fire Bolt', level: 0 });
        expect(text).toContain('Evocation cantrip');
    });

    it('falls back to slug derived from name', () => {
        const text = spellExplanation({ id: 'unknown-id', name: 'Cure Wounds', level: 1 });
        expect(text).toContain('Evocation 1');
    });

    it('returns generic message when spell is unknown', () => {
        const text = spellExplanation({ id: 'x', name: 'Mystery Spell', level: 3 });
        expect(text).toContain('No short description');
    });
});
