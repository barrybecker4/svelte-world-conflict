import type { Abilities } from '../types';

export type AbilityKey = keyof Abilities;

/** 5e L1 class saving throw proficiencies (ability keys). */
export const CLASS_SAVING_THROWS: Record<string, AbilityKey[]> = {
    barbarian: ['STR', 'CON'],
    bard: ['DEX', 'CHA'],
    cleric: ['WIS', 'CHA'],
    druid: ['INT', 'WIS'],
    fighter: ['STR', 'CON'],
    monk: ['STR', 'DEX'],
    paladin: ['WIS', 'CHA'],
    ranger: ['STR', 'DEX'],
    rogue: ['DEX', 'INT'],
    sorcerer: ['CON', 'CHA'],
    warlock: ['WIS', 'CHA'],
    wizard: ['INT', 'WIS']
};

export function classSavingThrows(charClass: string): AbilityKey[] {
    return CLASS_SAVING_THROWS[charClass.trim().toLowerCase()] ?? [];
}
