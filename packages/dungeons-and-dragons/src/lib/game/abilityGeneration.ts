import type { CharacterGender } from './characterOptions';
import type { Abilities } from './types';

export type AbilityKey = keyof Abilities;

const CLASS_PRIORITY: Record<string, AbilityKey[]> = {
    barbarian: ['STR', 'CON', 'DEX', 'WIS', 'INT', 'CHA'],
    bard: ['CHA', 'DEX', 'CON', 'WIS', 'INT', 'STR'],
    cleric: ['WIS', 'CON', 'STR', 'CHA', 'DEX', 'INT'],
    druid: ['WIS', 'CON', 'DEX', 'INT', 'CHA', 'STR'],
    fighter: ['STR', 'CON', 'DEX', 'WIS', 'INT', 'CHA'],
    monk: ['DEX', 'WIS', 'CON', 'STR', 'INT', 'CHA'],
    paladin: ['STR', 'CHA', 'CON', 'WIS', 'DEX', 'INT'],
    ranger: ['DEX', 'WIS', 'CON', 'STR', 'INT', 'CHA'],
    rogue: ['DEX', 'INT', 'CON', 'WIS', 'CHA', 'STR'],
    sorcerer: ['CHA', 'CON', 'DEX', 'WIS', 'INT', 'STR'],
    warlock: ['CHA', 'CON', 'DEX', 'WIS', 'INT', 'STR'],
    wizard: ['INT', 'CON', 'DEX', 'WIS', 'CHA', 'STR']
};

const DEFAULT_PRIORITY: AbilityKey[] = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'];

export function rollDie(sides: number, rng: () => number = Math.random): number {
    return Math.floor(rng() * sides) + 1;
}

export function roll4d6DropLowest(rng: () => number = Math.random): number {
    const rolls = [rollDie(6, rng), rollDie(6, rng), rollDie(6, rng), rollDie(6, rng)];
    rolls.sort((a, b) => a - b);
    return rolls[1]! + rolls[2]! + rolls[3]!;
}

export function classAbilityPriority(charClass: string): AbilityKey[] {
    const key = charClass.trim().toLowerCase();
    return CLASS_PRIORITY[key] ?? DEFAULT_PRIORITY;
}

export function assignAbilities(scores: number[], priority: AbilityKey[]): Abilities {
    const sorted = [...scores].sort((a, b) => b - a);
    const abilities = {} as Abilities;
    for (let i = 0; i < priority.length; i++) {
        abilities[priority[i]!] = sorted[i] ?? 10;
    }
    return abilities;
}

export function rollAbilitiesForClass(charClass: string, rng: () => number = Math.random): Abilities {
    const scores = Array.from({ length: 6 }, () => roll4d6DropLowest(rng));
    return assignAbilities(scores, classAbilityPriority(charClass));
}

export type FemaleBonusStat = 'DEX' | 'CON';

export function applyGenderModifiers(
    abilities: Abilities,
    gender: CharacterGender,
    rng: () => number = Math.random
): { abilities: Abilities; genderBonusStat?: FemaleBonusStat } {
    if (gender !== 'Female') {
        return { abilities };
    }
    const genderBonusStat: FemaleBonusStat = rng() < 0.5 ? 'DEX' : 'CON';
    return {
        abilities: {
            ...abilities,
            STR: abilities.STR - 1,
            [genderBonusStat]: abilities[genderBonusStat] + 1
        },
        genderBonusStat
    };
}
