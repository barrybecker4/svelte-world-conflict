import type { Abilities } from '../types';
import { rollDie } from '../dice/dice';

export type AbilityKey = keyof Abilities;

export { rollDie } from '../dice/dice';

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
    if (scores.length !== priority.length) {
        throw new Error(
            `assignAbilities: expected ${priority.length} scores, got ${scores.length}`
        );
    }
    const sorted = [...scores].sort((a, b) => b - a);
    const abilities = {} as Abilities;
    for (let i = 0; i < priority.length; i++) {
        const score = sorted[i];
        if (score === undefined) {
            throw new Error(`assignAbilities: missing score at index ${i}`);
        }
        abilities[priority[i]!] = score;
    }
    return abilities;
}

export function rollAbilitiesForClass(charClass: string, rng: () => number = Math.random): Abilities {
    const scores = Array.from({ length: 6 }, () => roll4d6DropLowest(rng));
    return assignAbilities(scores, classAbilityPriority(charClass));
}
