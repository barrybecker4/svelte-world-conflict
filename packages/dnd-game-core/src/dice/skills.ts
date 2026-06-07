import type { AbilityKey } from './classSavingThrows';

export const WWIK_SKILLS = [
    'Arcana',
    'History',
    'Investigation',
    'Nature',
    'Religion',
    'Insight'
] as const;

export type WwikSkill = (typeof WWIK_SKILLS)[number];

const SKILL_ABILITY: Record<WwikSkill, AbilityKey> = {
    Arcana: 'INT',
    History: 'INT',
    Investigation: 'INT',
    Nature: 'INT',
    Religion: 'INT',
    Insight: 'WIS'
};

export function skillAbility(skill: WwikSkill): AbilityKey {
    return SKILL_ABILITY[skill];
}

export function isWwikSkill(value: unknown): value is WwikSkill {
    return typeof value === 'string' && (WWIK_SKILLS as readonly string[]).includes(value);
}

export function normalizeWwikSkill(value: unknown): WwikSkill | undefined {
    if (typeof value !== 'string') return undefined;
    const match = WWIK_SKILLS.find((s) => s.toLowerCase() === value.trim().toLowerCase());
    return match;
}
