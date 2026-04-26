import type { BlackSwanEvent, GameState } from '../types';
import type { Industry } from '../types/core';
import { getResolvedPolicyOutcome } from '../policy/policyOutcomeLedger';

const STABILITY_REF = 0.85;

function normalizedPoliticalStability(macro: GameState['macro']): number {
    const p = macro.politicalStability ?? 0.8;
    if (p <= 1) return p;
    return p / 100;
}

function averageRegulatoryEnvironment(macro: GameState['macro']): number {
    const env = macro.regulatoryEnvironment;
    if (!env) return 0.5;
    const keys = Object.keys(env) as Industry[];
    if (keys.length === 0) return 0.5;
    let sum = 0;
    for (const k of keys) {
        sum += env[k] ?? 0.5;
    }
    return sum / keys.length;
}

function normalizedFiatConfidence(macro: GameState['macro']): number {
    const f = macro.fiatConfidence ?? 0.95;
    return f > 1 ? f / 100 : f;
}

function policyOutcome(state: GameState, decisionId: string): 'yes' | 'no' | undefined {
    return getResolvedPolicyOutcome(state.macro, decisionId);
}

function bitcoinStandardActive(macro: GameState['macro']): boolean {
    return (macro.occurredEventIds ?? []).includes('bitcoin_standard') || macro.monetaryStandard === 'bitcoin';
}

/** Higher when AI category tech multiplier and productivity run hot — raises tail risk for AI disaster events. */
function aiFrontierRunawayRiskMultiplier(macro: GameState['macro']): number {
    const aiMult = macro.techProgressMultiplier?.['ai'] ?? 1;
    const gain = macro.aiProductivityGain ?? 0;
    let bump = 1;
    if (aiMult > 1.08) {
        bump *= 1 + Math.min(0.55, (aiMult - 1.08) * 1.35);
    }
    if (gain > 0.32) {
        bump *= 1 + Math.min(0.38, (gain - 0.32) * 0.55);
    }
    return bump;
}

function chimerasPlusUnregulatedMindReading(state: GameState): boolean {
    return policyOutcome(state, 'chimeras') === 'yes' && policyOutcome(state, 'tech_read_thoughts') === 'no';
}

/**
 * Scales black-swan roll probability from macro trends, milestones, prior events, and policy outcomes.
 * Composes with policyModifiersFromPolicy and inflation-based modifiers in the daily roll.
 */
export function getContextProbabilityMultiplier(event: BlackSwanEvent, state: GameState): number {
    let m = 1;
    const macro = state.macro;
    const normS = normalizedPoliticalStability(macro);
    const milestones = macro.achievedMilestones;
    const occurred = macro.occurredEventIds ?? [];

    if (event.id === 'major_war' || event.id === 'terrorist_attack') {
        if (normS < STABILITY_REF) {
            const stress = (STABILITY_REF - normS) / STABILITY_REF;
            m *= 1 + stress * 1.35;
        }
    }

    if (event.id === 'civil_unrest') {
        if (normS < 0.5) {
            m *= 1 + (0.5 - normS) * 1.5;
        }
    }

    if (event.id === 'authoritarian_rise') {
        const reg = averageRegulatoryEnvironment(macro);
        const fiat = normalizedFiatConfidence(macro);
        if (reg < 0.48 && fiat < 0.62) {
            m *= 1.22 + (0.48 - reg) * 0.9 + (0.62 - fiat) * 0.45;
        }
        if (policyOutcome(state, 'debank_crypto') === 'yes') {
            m *= 1.16;
        }
        if (chimerasPlusUnregulatedMindReading(state)) {
            m *= 1.2;
        }
        if (policyOutcome(state, 'cognitive_enhancement') === 'yes') {
            m *= 1.08;
        }
        if (policyOutcome(state, 'tech_read_thoughts') === 'no') {
            m *= 1.1;
        }
    }

    if (event.id === 'nuclear_meltdown') {
        if (milestones.includes('energy_free')) m *= 0.35;
        else if (milestones.includes('fusion_40_percent')) m *= 0.55;
        else if (milestones.includes('fusion_10_percent')) m *= 0.9;
    }

    if (event.id === 'pandemic' || event.id === 'major_pandemic') {
        if (milestones.includes('gene_editing_many_diseases')) {
            m *= 1.12;
        }
    }

    const fusionCommons = policyOutcome(state, 'fusion_commons');
    const energyLimits = policyOutcome(state, 'energy_limits');

    if (event.id === 'resource_depletion') {
        if (fusionCommons === 'yes') m *= 0.88;
        if (fusionCommons === 'no') m *= 1.08;
        if (energyLimits === 'yes') m *= 0.92;
    }

    if (event.id === 'climate_catastrophe') {
        if (fusionCommons === 'yes') m *= 0.9;
        if (energyLimits === 'yes') m *= 0.92;
        if (fusionCommons === 'no') m *= 1.05;
        if (energyLimits === 'no') m *= 1.04;
    }

    if (event.id === 'energy_blackout' || event.id === 'solar_superstorm') {
        if (energyLimits === 'yes') m *= 0.84;
        if (fusionCommons === 'yes') m *= 0.88;
        if (energyLimits === 'no') m *= 1.06;
    }

    if (event.id === 'global_cbdc_launch') {
        const adopt = macro.bitcoinAdoption;
        if (adopt >= 55) m *= 0.35;
        else if (adopt >= 35) m *= 0.55;
        else if (adopt >= 20) m *= 0.75;
        if (chimerasPlusUnregulatedMindReading(state)) {
            m *= 1.14;
        }
    }

    if (event.id === 'stablecoin_depeg') {
        if (occurred.includes('global_cbdc_launch')) m *= 1.28;
        if (macro.bitcoinAdoption >= 25) m *= 1.12;
    }

    if (event.id === 'kessler_syndrome') {
        if (policyOutcome(state, 'celestial_ownership') === 'yes') m *= 1.22;
        if (policyOutcome(state, 'planetary_governance') === 'yes') m *= 0.88;
    }

    if (event.id === 'alien_contact' && milestones.includes('mars_landing')) {
        m *= 1.12;
    }

    if (
        (event.id === 'flash_crash_stocks' || event.id === 'flash_crash_crypto') &&
        milestones.includes('ai_workers_viable')
    ) {
        m *= 1.12;
    }

    if (event.id === 'major_war' && policyOutcome(state, 'robot_weapons_banned') === 'no') {
        m *= 1.2;
    }
    if (event.id === 'major_war' && policyOutcome(state, 'strict_crypto_regulation') === 'yes') {
        m *= 1.06;
    }
    if (event.id === 'terrorist_attack' && policyOutcome(state, 'robot_weapons_banned') === 'no') {
        m *= 1.12;
    }
    if (event.id === 'terrorist_attack' && policyOutcome(state, 'strict_crypto_regulation') === 'yes') {
        m *= 1.08;
    }

    if (event.id === 'civil_unrest') {
        if (policyOutcome(state, 'robot_police') === 'yes') m *= 0.88;
        if (policyOutcome(state, 'robot_police') === 'no') m *= 1.08;
    }

    if (event.id === 'china_leads_asi_race') {
        const adopt = macro.bitcoinAdoption ?? 0;
        if (adopt < 18) m *= 1.14;
        if (normS < 0.55) m *= 1.1;
        if (milestones.includes('agi') && normS < 0.72) m *= 1.08;
    }

    if (event.id === 'ai_takeover') {
        const guardrails = [
            policyOutcome(state, 'ai_political_office') === 'no',
            policyOutcome(state, 'ai_ethical_lethal_decisions') === 'no',
            policyOutcome(state, 'ai_global_limits') === 'yes',
            policyOutcome(state, 'ai_alignment') === 'yes'
        ];
        const guardrailCount = guardrails.filter(Boolean).length;
        if (guardrailCount > 0) {
            // Each aligned governance decision incrementally reduces takeover risk.
            m *= Math.pow(0.88, guardrailCount);
        }
        if (guardrailCount === 4) {
            // Extra compound effect when full guardrail stack is in place.
            m *= 0.62;
        }
        if (policyOutcome(state, 'ai_ethical_lethal_decisions') === 'yes') {
            m *= 1.12;
        }
        if (policyOutcome(state, 'tech_read_thoughts') === 'no') {
            m *= 1.14;
        }
        if (policyOutcome(state, 'kill_sentient_ai') === 'yes') {
            m *= 1.08;
        }
    }

    if (event.id === 'ai_revolt' || event.id === 'grey_goo') {
        if (policyOutcome(state, 'kill_sentient_ai') === 'yes') {
            m *= 1.06;
        }
        if (policyOutcome(state, 'ai_alignment') === 'yes') {
            m *= 0.92;
        }
    }

    if (event.id === 'ai_takeover' || event.id === 'ai_revolt' || event.id === 'grey_goo') {
        m *= aiFrontierRunawayRiskMultiplier(macro);
    }

    if (bitcoinStandardActive(macro)) {
        if (event.id === 'civil_unrest') m *= 0.5;
        if (event.id === 'political_instability') m *= 0.58;
        if (event.id === 'authoritarian_rise') m *= 0.72;
        if (event.id === 'major_war') m *= 0.48;
        if (event.id === 'terrorist_attack') m *= 0.82;
        if (event.id === 'cyberattack') m *= 0.85;
    }

    return m;
}
