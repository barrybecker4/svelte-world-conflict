import type { CharacterSheet, Spell, SpellSlots } from './types';

const FULL_CASTERS = new Set(['bard', 'cleric', 'druid', 'sorcerer', 'wizard']);
const PACT_CASTERS = new Set(['warlock']);
const HALF_CASTERS_L2 = new Set(['paladin', 'ranger']);

export function isSpellcaster(charClass: string): boolean {
    const key = charClass.trim().toLowerCase();
    return FULL_CASTERS.has(key) || PACT_CASTERS.has(key) || HALF_CASTERS_L2.has(key);
}

export function showsSpellList(sheet: CharacterSheet): boolean {
    return sheet.spells.length > 0;
}

export function normalizeSpellSlots(slots: SpellSlots | undefined): SpellSlots {
    return slots?.byLevel ? slots : { byLevel: {} };
}

export function slotLevelKey(level: number): string {
    return String(level);
}

export function canCastSpell(sheet: CharacterSheet, spell: Spell): boolean {
    if (spell.level === 0) return true;
    const slots = normalizeSpellSlots(sheet.spellSlots);
    const entry = slots.byLevel[slotLevelKey(spell.level)];
    if (!entry || entry.max <= 0) return false;
    return entry.used < entry.max;
}

export function spellUnavailable(sheet: CharacterSheet, spell: Spell): boolean {
    return !canCastSpell(sheet, spell);
}
