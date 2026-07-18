import type { CharacterSheet } from '../character/types';
import { createStarterSheet } from '../lifecycle/phases';
import { COMPANION_OWNER_SLOT } from './constants';

const ROLE_CLASS: Record<string, string> = {
    guide: 'Ranger',
    scout: 'Ranger',
    fighter: 'Fighter',
    warrior: 'Fighter',
    guard: 'Fighter',
    cleric: 'Cleric',
    healer: 'Cleric',
    mage: 'Wizard',
    wizard: 'Wizard',
    rogue: 'Rogue',
    thief: 'Rogue',
    bard: 'Bard'
};

function classFromRoleHint(roleHint?: string): string {
    if (!roleHint) return 'Fighter';
    const key = roleHint.trim().toLowerCase();
    if (ROLE_CLASS[key]) return ROLE_CLASS[key]!;
    for (const [k, cls] of Object.entries(ROLE_CLASS)) {
        if (key.includes(k)) return cls;
    }
    return 'Fighter';
}

/** Seed a GM-only companion sheet; sheet-sync refines later. */
export function createCompanionSheet(companionId: string, name: string, roleHint?: string): CharacterSheet {
    const sheet = createStarterSheet(0, name, classFromRoleHint(roleHint), 'Human', 'Male');
    return {
        ...sheet,
        id: companionId,
        ownerSlot: COMPANION_OWNER_SLOT,
        notes: roleHint ? `Companion role: ${roleHint}` : 'Traveling companion'
    };
}
