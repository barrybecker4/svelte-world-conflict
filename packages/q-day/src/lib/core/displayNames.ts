import type { SchemeId } from './types';
import type { Archetype } from './coop/types';

/**
 * Lead player-facing name.
 * Where two names exist, this is the one newer specs use — except Falcon,
 * which is still the name people actually say. The other name is in SCHEME_ALIASES.
 */
export const SCHEME_DISPLAY_NAMES: Record<SchemeId, string> = {
    schnorr: 'Schnorr',
    'slh-dsa': 'SLH-DSA',
    shrincs: 'SHRINCS',
    'ml-dsa': 'ML-DSA',
    falcon: 'Falcon'
};

/**
 * The other name for the same scheme.
 * SLH-DSA / SPHINCS+ and ML-DSA / Dilithium: FIPS renamed the competition submissions;
 * both names are still common, and pre-standard bytes are not a drop-in match.
 * Falcon / FN-DSA: Falcon is far more common; FN-DSA is the forthcoming FIPS 206 name.
 */
export const SCHEME_ALIASES: Partial<Record<SchemeId, string>> = {
    'slh-dsa': 'SPHINCS+',
    'ml-dsa': 'Dilithium',
    falcon: 'FN-DSA'
};

export function schemeAlias(id: string): string | undefined {
    return SCHEME_ALIASES[id as SchemeId];
}

/** Lead name, with the other common name in parentheses when one exists. */
export function schemeDisplayName(id: string): string {
    const primary = SCHEME_DISPLAY_NAMES[id as SchemeId] ?? id;
    const alias = SCHEME_ALIASES[id as SchemeId];
    return alias ? `${primary} (${alias})` : primary;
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
