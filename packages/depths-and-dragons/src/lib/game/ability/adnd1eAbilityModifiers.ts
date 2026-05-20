import type { CharacterGender, CharacterRace } from '../character/characterOptions';
import { normalizeCharacterRace } from '../character/characterOptions';
import type { AbilityKey } from './abilityGeneration';
import type { Abilities } from '../types';

export type FemaleBonusStat = 'DEX' | 'CON';

/** AD&D 1e PHB / UA racial ability adjustments (Dragonborn/Tiefling use existing race analogs). */
export const RACE_ABILITY_DELTAS: Record<CharacterRace, Partial<Record<AbilityKey, number>>> = {
    Human: {},
    Dwarf: { CON: 1, CHA: -1 },
    Elf: { DEX: 1, CON: -1 },
    Gnome: { INT: 1, WIS: -1 },
    'Half-Elf': {},
    Halfling: { DEX: 1, STR: -1 },
    'Half-Orc': { STR: 1, CON: 1, CHA: -2 },
    Dragonborn: { STR: 1, CON: 1, CHA: -2 },
    Tiefling: {}
};

function applyDeltas(abilities: Abilities, deltas: Partial<Record<AbilityKey, number>>): Abilities {
    const next = { ...abilities };
    for (const key of Object.keys(deltas) as AbilityKey[]) {
        const delta = deltas[key];
        if (delta !== undefined) {
            next[key] = abilities[key] + delta;
        }
    }
    return next;
}

export function applyRaceModifiers(abilities: Abilities, race: string): Abilities {
    const normalized = normalizeCharacterRace(race);
    if (!normalized) {
        return abilities;
    }
    return applyDeltas(abilities, RACE_ABILITY_DELTAS[normalized]);
}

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

export function applyAdnd1eAbilityModifiers(
    abilities: Abilities,
    race: string,
    gender: CharacterGender,
    rng: () => number = Math.random
): { abilities: Abilities; genderBonusStat?: FemaleBonusStat } {
    const afterRace = applyRaceModifiers(abilities, race);
    return applyGenderModifiers(afterRace, gender, rng);
}
