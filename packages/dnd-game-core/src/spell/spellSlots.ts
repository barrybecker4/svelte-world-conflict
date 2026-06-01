import type { CharacterSheet, Spell, SpellSlots } from '../types';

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

export function spellSlotsRemaining(entry: { max: number; used: number }): number {
    return Math.max(0, entry.max - entry.used);
}

/** Remaining/max — matches how players expect slot counts on a character sheet. */
export function formatSpellSlotDisplay(lvl: string, entry: { max: number; used: number }): string {
    return `L${lvl} ${spellSlotsRemaining(entry)}/${entry.max}`;
}

/** Snapshot line for LLM bookkeeping (avoids confusing used/max with remaining/max). */
export function formatSpellSlotForPrompt(lvl: string, entry: { max: number; used: number }): string {
    const remaining = spellSlotsRemaining(entry);
    return `L${lvl} ${remaining}/${entry.max} remaining (${entry.used} used of ${entry.max})`;
}

export function clampSpellSlotEntry(entry: { max: number; used: number }): void {
    entry.used = Math.max(0, Math.min(entry.max, entry.used));
}
