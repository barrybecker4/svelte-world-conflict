import type { CharacterSheet, Spell } from '../../types';

/** Standard pronoun fallback when the sheet has no gender recorded. */
const DEFAULT_GENDER = 'Male';

/** Character header subtitle e.g. "Human • Fighter • Male". */
export function characterSubtitle(sheet: CharacterSheet): string {
    return [sheet.race, sheet.class, sheet.gender ?? DEFAULT_GENDER].join(' • ');
}

/** Compact currency line: "12 Gp • 5 Sp". Silver defaults to 0. */
export function currencyDisplay(sheet: CharacterSheet): string {
    return `${sheet.gold} Gp • ${sheet.silver ?? 0} Sp`;
}

/** "Current/Max" HP display. */
export function hpDisplay(sheet: CharacterSheet): string {
    return `${sheet.hp.current}/${sheet.hp.max}`;
}

export type SheetHpStatus = 'Wounded' | 'Critically Wounded' | 'Unconscious' | 'Dead';

function hasDeadCondition(sheet: CharacterSheet): boolean {
    return sheet.conditions.some((c) => c.toLowerCase() === 'dead');
}

/** Player-facing HP status for sheet headers; null when at full HP. */
export function sheetHpStatus(sheet: CharacterSheet): SheetHpStatus | null {
    const { current, max } = sheet.hp;
    if (hasDeadCondition(sheet) || current < 0) return 'Dead';
    if (current === 0) return 'Unconscious';
    if (current * 4 < max) return 'Critically Wounded';
    if (current < max) return 'Wounded';
    return null;
}

/** Languages other than Common; "Common" is implicit and filtered out. */
export function nonCommonLanguages(sheet: CharacterSheet): string[] {
    const langs = sheet.languages ?? ['Common'];
    return langs.filter((l) => l.toLowerCase() !== 'common');
}

/** Cantrips on this sheet (level === 0). */
export function cantrips(sheet: CharacterSheet): Spell[] {
    return sheet.spells.filter((s) => s.level === 0);
}

/** Leveled spells on this sheet (level >= 1). */
export function leveledSpells(sheet: CharacterSheet): Spell[] {
    return sheet.spells.filter((s) => s.level > 0);
}

/** Whether the features collapsible should be shown at all. */
export function showFeaturesSection(sheet: CharacterSheet): boolean {
    const featureCount = sheet.features?.length ?? 0;
    return featureCount > 0 || nonCommonLanguages(sheet).length > 0;
}
