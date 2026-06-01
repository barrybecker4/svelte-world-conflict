import type { Abilities } from '../types';
import type { AbilityKey } from './abilityGeneration';

export const ABILITY_ORDER: AbilityKey[] = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'];

export const ABILITY_LABELS: Record<AbilityKey, string> = {
    STR: 'Strength',
    DEX: 'Dexterity',
    CON: 'Constitution',
    INT: 'Intelligence',
    WIS: 'Wisdom',
    CHA: 'Charisma'
};

export function abilityEntries(abilities: Abilities): { key: AbilityKey; label: string; score: number }[] {
    return ABILITY_ORDER.map((key) => ({
        key,
        label: ABILITY_LABELS[key],
        score: abilities[key]
    }));
}
