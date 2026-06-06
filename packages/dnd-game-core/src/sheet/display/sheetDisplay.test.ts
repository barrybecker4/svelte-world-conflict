import { describe, expect, it } from 'vitest';
import type { CharacterSheet } from '../../types';
import {
    cantrips,
    characterSubtitle,
    currencyDisplay,
    hpDisplay,
    leveledSpells,
    nonCommonLanguages,
    sheetHpStatus,
    showFeaturesSection
} from './sheetDisplay';

function makeSheet(overrides: Partial<CharacterSheet> = {}): CharacterSheet {
    return {
        id: 's0',
        ownerSlot: 0,
        name: 'Aldric',
        class: 'Fighter',
        race: 'Human',
        gender: 'Male',
        level: 1,
        hp: { current: 10, max: 12 },
        ac: 14,
        abilities: { STR: 14, DEX: 10, CON: 12, INT: 10, WIS: 10, CHA: 10 },
        savingThrows: [],
        skills: [],
        inventory: [],
        spells: [],
        spellSlots: { byLevel: {} },
        languages: ['Common'],
        features: [],
        conditions: [],
        xp: 0,
        gold: 5,
        silver: 8,
        notes: '',
        ...overrides
    };
}

describe('characterSubtitle', () => {
    it('joins race, class, and gender with bullets', () => {
        expect(characterSubtitle(makeSheet())).toBe('Human • Fighter • Male');
    });

    it('defaults missing gender to Male', () => {
        const sheet = makeSheet({ gender: undefined as unknown as string });
        expect(characterSubtitle(sheet)).toBe('Human • Fighter • Male');
    });
});

describe('currencyDisplay', () => {
    it('shows gold and silver pieces', () => {
        expect(currencyDisplay(makeSheet({ gold: 12, silver: 4 }))).toBe('12 Gp • 4 Sp');
    });

    it('defaults missing silver to 0', () => {
        expect(currencyDisplay(makeSheet({ gold: 0, silver: undefined }))).toBe('0 Gp • 0 Sp');
    });
});

describe('hpDisplay', () => {
    it('formats current/max', () => {
        expect(hpDisplay(makeSheet({ hp: { current: 7, max: 12 } }))).toBe('7/12');
    });
});

describe('sheetHpStatus', () => {
    it('returns null at full HP', () => {
        expect(sheetHpStatus(makeSheet({ hp: { current: 10, max: 10 } }))).toBeNull();
    });

    it('returns Wounded for any damage below max above 25%', () => {
        expect(sheetHpStatus(makeSheet({ hp: { current: 9, max: 10 } }))).toBe('Wounded');
        expect(sheetHpStatus(makeSheet({ hp: { current: 3, max: 10 } }))).toBe('Wounded');
    });

    it('returns Critically Wounded below 25% of max', () => {
        expect(sheetHpStatus(makeSheet({ hp: { current: 2, max: 10 } }))).toBe('Critically Wounded');
    });

    it('returns Wounded at exactly 25% of max', () => {
        expect(sheetHpStatus(makeSheet({ hp: { current: 1, max: 4 } }))).toBe('Wounded');
    });

    it('returns Unconscious at 0 HP', () => {
        expect(sheetHpStatus(makeSheet({ hp: { current: 0, max: 10 } }))).toBe('Unconscious');
    });

    it('returns Dead below 0 HP', () => {
        expect(sheetHpStatus(makeSheet({ hp: { current: -1, max: 10 } }))).toBe('Dead');
    });

    it('returns Dead when dead condition is present', () => {
        expect(
            sheetHpStatus(makeSheet({ hp: { current: 5, max: 10 }, conditions: ['Dead'] }))
        ).toBe('Dead');
    });
});

describe('nonCommonLanguages', () => {
    it('filters out Common case-insensitively', () => {
        expect(nonCommonLanguages(makeSheet({ languages: ['Common', 'Elvish', 'common'] }))).toEqual(
            ['Elvish']
        );
    });

    it('defaults to a list with only Common, returning an empty array', () => {
        expect(nonCommonLanguages(makeSheet({ languages: undefined as unknown as string[] }))).toEqual(
            []
        );
    });

    it('returns the list unchanged when Common is absent', () => {
        expect(nonCommonLanguages(makeSheet({ languages: ['Elvish', 'Dwarvish'] }))).toEqual([
            'Elvish',
            'Dwarvish'
        ]);
    });
});

describe('cantrips / leveledSpells', () => {
    const sheet = makeSheet({
        spells: [
            { id: 'lt', name: 'Light', level: 0 },
            { id: 'fb', name: 'Fireball', level: 3 },
            { id: 'gd', name: 'Guidance', level: 0 }
        ]
    });

    it('separates cantrips from leveled spells', () => {
        expect(cantrips(sheet).map((s) => s.name)).toEqual(['Light', 'Guidance']);
        expect(leveledSpells(sheet).map((s) => s.name)).toEqual(['Fireball']);
    });
});

describe('showFeaturesSection', () => {
    it('is true when features exist', () => {
        expect(showFeaturesSection(makeSheet({ features: ['Second Wind'] }))).toBe(true);
    });

    it('is true when non-common languages exist', () => {
        expect(showFeaturesSection(makeSheet({ languages: ['Common', 'Elvish'] }))).toBe(true);
    });

    it('is false when only Common is known and no features exist', () => {
        expect(showFeaturesSection(makeSheet({ features: [], languages: ['Common'] }))).toBe(false);
    });
});
