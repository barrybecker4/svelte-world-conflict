import type { SchemeId } from './types';
import type { Archetype } from './coop/types';

/** Canonical player-facing scheme names (consistent casing everywhere). */
export const SCHEME_DISPLAY_NAMES: Record<SchemeId, string> = {
    schnorr: 'Schnorr',
    'slh-dsa': 'SLH-DSA',
    shrincs: 'SHRINCS',
    'ml-dsa': 'ML-DSA',
    falcon: 'Falcon'
};

export function schemeDisplayName(id: string): string {
    return SCHEME_DISPLAY_NAMES[id as SchemeId] ?? id;
}

/** Short archetype labels for results / secondary UI (not raw ids). */
export const ARCHETYPE_DISPLAY_NAMES: Record<Archetype, string> = {
    'cold-vault': 'Cold vault',
    'hardware-wallet': 'Hardware wallet',
    'exchange-hot': 'Exchange (hot)',
    lightning: 'Lightning',
    'multisig-treasury': 'Multisig treasury'
};

export function archetypeDisplayName(id: string): string {
    return ARCHETYPE_DISPLAY_NAMES[id as Archetype] ?? id;
}
