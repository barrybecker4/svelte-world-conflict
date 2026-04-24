/**
 * Map Black Swan event IDs to sound effects (explosion, alarm bell, or generic alarm).
 */

import { SOUNDS, type SoundType } from './sounds';

const EXPLOSION_EVENT_IDS = new Set([
    'alien_war',
    'major_war',
    'nuclear_war_limited',
    'nuclear_war_collapse',
    'nuclear_war_extinction',
    'asteroid_impact',
    'terrorist_attack',
    'kessler_syndrome'
]);

const ALARM_BELL_EVENT_IDS = new Set([
    'climate_catastrophe',
    'flash_crash',
    'financial_crisis',
    'sovereign_debt_crisis',
    'nuclear_meltdown',
    'grey_goo',
    'major_pandemic',
    'ai_takeover',
    'ai_singularity_crisis',
    'ai_revolt',
    'ai_humanity_stalemate',
    'defeat_rogue_ai',
    'exchange_hack',
    'supply_chain_collapse',
    'fiscal_cliff_standoff',
    'solar_superstorm',
    'stablecoin_depeg'
]);

export function getBlackSwanSoundForEvent(eventId: string): SoundType {
    if (EXPLOSION_EVENT_IDS.has(eventId)) return SOUNDS.BLACK_SWAN_EXPLOSION;
    if (ALARM_BELL_EVENT_IDS.has(eventId)) return SOUNDS.BLACK_SWAN_ALARM_BELL;
    return SOUNDS.BLACK_SWAN_ALARM;
}
