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
    'kessler_syndrome',
    'planetary_independence_war',
    'mars_regional_ownership_war',
    'mars_red_green_civil_war',
    'uploaded_biohuman_war',
    'preemptive_alien_strike',
    'mistaken_alien_war',
    'dangerous_aliens_destroy_humanity'
]);

const ALARM_BELL_EVENT_IDS = new Set([
    'climate_catastrophe',
    'flash_crash',
    'flash_crash_stocks',
    'flash_crash_crypto',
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
    'stablecoin_depeg',
    'ai_world_government',
    'uploaded_legacy_energy_struggle',
    'asteroid_company_fiefdoms',
    'alien_cultural_contagion'
]);

export function getBlackSwanSoundForEvent(eventId: string): SoundType {
    if (EXPLOSION_EVENT_IDS.has(eventId)) return SOUNDS.BLACK_SWAN_EXPLOSION;
    if (ALARM_BELL_EVENT_IDS.has(eventId)) return SOUNDS.BLACK_SWAN_ALARM_BELL;
    return SOUNDS.BLACK_SWAN_ALARM;
}
