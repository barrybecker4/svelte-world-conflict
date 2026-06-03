import { describe, expect, it } from 'vitest';
import type { CharacterSheet } from '../../types';
import { defaultSpellSlots, normalizeCharacterSheet } from './sheetDefaults';

function minimalSheet(overrides: Partial<CharacterSheet> = {}): CharacterSheet {
    return {
        id: 's0',
        ownerSlot: 0,
        name: 'Test',
        class: 'Fighter',
        race: 'Human',
        gender: 'Female',
        level: 1,
        hp: { current: 8, max: 10 },
        ac: 14,
        abilities: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 },
        savingThrows: [],
        skills: [],
        inventory: [],
        spells: [],
        spellSlots: { byLevel: {} },
        languages: [],
        features: [],
        conditions: [],
        xp: 0,
        gold: 0,
        notes: '',
        ...overrides
    };
}

describe('defaultSpellSlots', () => {
    it('returns empty byLevel map', () => {
        expect(defaultSpellSlots()).toEqual({ byLevel: {} });
    });
});

describe('normalizeCharacterSheet', () => {
    it('fills defaults for missing optional fields', () => {
        const sheet = minimalSheet({
            gender: undefined,
            languages: undefined,
            features: undefined,
            spells: undefined,
            xp: undefined,
            spellSlots: undefined
        });
        const out = normalizeCharacterSheet(sheet);
        expect(out.gender).toBe('Male');
        expect(out.languages).toEqual(['Common']);
        expect(out.features).toEqual([]);
        expect(out.spells).toEqual([]);
        expect(out.xp).toBe(0);
        expect(out.spellSlots).toEqual({ byLevel: {} });
    });

    it('clamps spell slot used counts into valid range', () => {
        const sheet = minimalSheet({
            spellSlots: { byLevel: { '1': { max: 2, used: 99 } } }
        });
        const out = normalizeCharacterSheet(sheet);
        expect(out.spellSlots.byLevel['1']!.used).toBe(2);
    });
});
