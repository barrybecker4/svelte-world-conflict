import { abilityModifier } from '../../dice/dnd5eModifiers';
import type { Abilities, Item } from '../types';

const CLASS_HIT_DIE: Record<string, number> = {
    barbarian: 12,
    fighter: 10,
    paladin: 10,
    ranger: 10,
    bard: 8,
    cleric: 8,
    druid: 8,
    monk: 8,
    rogue: 8,
    warlock: 8,
    sorcerer: 6,
    wizard: 6
};

const DEFAULT_HIT_DIE = 8;

function classKey(charClass: string): string {
    return charClass.trim().toLowerCase();
}

export function classHitDie(charClass: string): number {
    return CLASS_HIT_DIE[classKey(charClass)] ?? DEFAULT_HIT_DIE;
}

export function startingMaxHp(charClass: string, abilities: Abilities): number {
    const max = classHitDie(charClass) + abilityModifier(abilities.CON);
    return Math.max(1, max);
}

function hasInventoryId(inventory: Item[], id: string): boolean {
    return inventory.some((item) => item.id === id);
}

function hasUnarmoredDefense(features: string[]): boolean {
    return features.some((f) => f === 'Unarmored Defense' || f.startsWith('Unarmored Defense'));
}

function hasDefenseFightingStyle(features: string[]): boolean {
    return features.some((f) => f.includes('Fighting Style: Defense'));
}

function unarmoredDefenseAc(charClass: string, abilities: Abilities): number {
    const dex = abilityModifier(abilities.DEX);
    if (classKey(charClass) === 'monk') {
        return 10 + dex + abilityModifier(abilities.WIS);
    }
    return 10 + dex + abilityModifier(abilities.CON);
}

function armorBaseAc(inventory: Item[], abilities: Abilities): number {
    if (hasInventoryId(inventory, 'chain-mail')) {
        return 16;
    }
    if (hasInventoryId(inventory, 'scale-mail')) {
        return 14 + Math.min(abilityModifier(abilities.DEX), 2);
    }
    if (hasInventoryId(inventory, 'leather-armor')) {
        return 11 + abilityModifier(abilities.DEX);
    }
    return 10 + abilityModifier(abilities.DEX);
}

export function startingAc(opts: {
    charClass: string;
    abilities: Abilities;
    inventory: Item[];
    features: string[];
}): number {
    const { charClass, abilities, inventory, features } = opts;
    let ac = hasUnarmoredDefense(features)
        ? unarmoredDefenseAc(charClass, abilities)
        : armorBaseAc(inventory, abilities);

    if (hasInventoryId(inventory, 'shield') || hasInventoryId(inventory, 'wooden-shield')) {
        ac += 2;
    }
    if (hasDefenseFightingStyle(features)) {
        ac += 1;
    }
    return ac;
}
