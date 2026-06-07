import type { Abilities, CharacterSheet } from '../types';
import { classSavingThrows, type AbilityKey } from './classSavingThrows';
import { isWwikSkill, skillAbility, type WwikSkill } from './skills';

export function abilityModifier(score: number): number {
    return Math.floor((score - 10) / 2);
}

/** 5e proficiency by character level. */
export function proficiencyBonus(level: number): number {
    if (level >= 17) return 6;
    if (level >= 13) return 5;
    if (level >= 9) return 4;
    if (level >= 5) return 3;
    return 2;
}

const PRIMARY_ATTACK_ABILITY: Record<string, AbilityKey> = {
    barbarian: 'STR',
    fighter: 'STR',
    paladin: 'STR',
    cleric: 'STR',
    monk: 'DEX',
    rogue: 'DEX',
    ranger: 'DEX',
    bard: 'DEX',
    druid: 'WIS',
    wizard: 'INT',
    sorcerer: 'CHA',
    warlock: 'CHA'
};

export function primaryAttackAbility(charClass: string): AbilityKey {
    return PRIMARY_ATTACK_ABILITY[charClass.trim().toLowerCase()] ?? 'STR';
}

function isProficientInSave(sheet: CharacterSheet, ability: AbilityKey): boolean {
    const key = ability.toLowerCase();
    if (sheet.savingThrows.some((s) => s.toUpperCase() === ability || s.toLowerCase() === key)) {
        return true;
    }
    return classSavingThrows(sheet.class).includes(ability);
}

export function attackBonus(sheet: CharacterSheet, ability?: AbilityKey): number {
    const ab =
        ability ??
        primaryAttackAbility(sheet.class);
    return abilityModifier(sheet.abilities[ab]) + proficiencyBonus(sheet.level);
}

export function savingThrowBonus(sheet: CharacterSheet, ability: AbilityKey): number {
    const mod = abilityModifier(sheet.abilities[ability]);
    return isProficientInSave(sheet, ability) ? mod + proficiencyBonus(sheet.level) : mod;
}

export function abilityCheckBonus(sheet: CharacterSheet, ability: AbilityKey): number {
    const skillKey = ability.toLowerCase();
    const proficient =
        sheet.skills.some((s) => s.toLowerCase() === skillKey) ||
        sheet.skills.some((s) => s.toUpperCase() === ability);
    const mod = abilityModifier(sheet.abilities[ability]);
    return proficient ? mod + proficiencyBonus(sheet.level) : mod;
}

export function skillCheckBonus(sheet: CharacterSheet, skillName: WwikSkill | string): number {
    const normalized = skillName.trim();
    const ability = isWwikSkill(normalized) ? skillAbility(normalized) : undefined;
    if (!ability) return abilityCheckBonus(sheet, 'INT');
    const proficient = sheet.skills.some((s) => s.toLowerCase() === normalized.toLowerCase());
    const mod = abilityModifier(sheet.abilities[ability]);
    return proficient ? mod + proficiencyBonus(sheet.level) : mod;
}

export function modifierForRoll(
    sheet: CharacterSheet,
    kind: 'attack' | 'save' | 'check',
    ability?: AbilityKey
): number {
    const ab = ability ?? primaryAttackAbility(sheet.class);
    if (kind === 'attack') return attackBonus(sheet, ab);
    if (kind === 'save') return savingThrowBonus(sheet, ab);
    return abilityCheckBonus(sheet, ab);
}
