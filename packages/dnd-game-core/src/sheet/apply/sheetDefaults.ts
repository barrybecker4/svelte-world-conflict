import type { CharacterSheet, SpellSlots } from '../../types';
import { clampSpellSlotEntry } from '../../spell/spellSlots';

export function defaultSpellSlots(): SpellSlots {
    return { byLevel: {} };
}

export function normalizeCharacterSheet(sheet: CharacterSheet): CharacterSheet {
    const spellSlots = sheet.spellSlots?.byLevel ? sheet.spellSlots : defaultSpellSlots();
    for (const entry of Object.values(spellSlots.byLevel)) {
        clampSpellSlotEntry(entry);
    }
    return {
        ...sheet,
        gender: sheet.gender ?? 'Male',
        languages: sheet.languages?.length ? sheet.languages : ['Common'],
        features: sheet.features ?? [],
        spellSlots,
        spells: sheet.spells ?? [],
        xp: sheet.xp ?? 0
    };
}
