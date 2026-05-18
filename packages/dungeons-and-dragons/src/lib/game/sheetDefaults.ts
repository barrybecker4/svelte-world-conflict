import type { CharacterSheet, SpellSlots } from './types';

export function defaultSpellSlots(): SpellSlots {
    return { byLevel: {} };
}

export function normalizeCharacterSheet(sheet: CharacterSheet): CharacterSheet {
    return {
        ...sheet,
        gender: sheet.gender ?? 'Male',
        languages: sheet.languages?.length ? sheet.languages : ['Common'],
        features: sheet.features ?? [],
        spellSlots: sheet.spellSlots?.byLevel ? sheet.spellSlots : defaultSpellSlots(),
        spells: sheet.spells ?? [],
        xp: sheet.xp ?? 0
    };
}
