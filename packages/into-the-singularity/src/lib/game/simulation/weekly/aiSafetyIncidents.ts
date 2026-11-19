/**
 * Per-company weekly AI safety-incident roll.
 *
 * Each weekly tick, per active company, we roll once against a base hazard
 * rate scaled down by the company's `safetyScore`. If it fires, we apply
 * severity-scaled penalties (lower for high-safety companies) to:
 *   - the company's brandStrength
 *   - macro.fearIndex (industry-wide reputational shock)
 *   - macro.regulatoryEnvironment[industry] (tightening)
 *
 * The lever is intentionally not invincibility: even at safetyScore 100 the
 * probability multiplier floors at 0.2 and severity floors at 0.25, so
 * companies still face baseline tail risk from external factors.
 *
 * All rolls are seeded by company id + ISO date so the same week reproduces.
 */

import { v4 as uuidv4 } from 'uuid';
import type { Company, GameState } from '#lib/game/types.js';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import { appendEvent } from '#lib/game/utils/eventLogUtils.js';
import {
    safetyIncidentProbabilityMultiplier,
    safetyIncidentSeverityMultiplier
} from '#lib/game/company/safetyResearch.js';

/** Base weekly probability of an incident at safetyScore 0, per company. */
export const SAFETY_INCIDENT_BASE_WEEKLY_PROBABILITY = 0.005;
/** Brand strength loss at full severity (severityMult 1.0); scaled down by mult. */
export const SAFETY_INCIDENT_BRAND_PENALTY_BASE = 8;
/** Fear index bump at full severity. */
export const SAFETY_INCIDENT_FEAR_BUMP_BASE = 1.0;
/** Regulatory tightening (per-industry) at full severity; clamped 0..1 in macro. */
export const SAFETY_INCIDENT_REGULATORY_TIGHTEN_BASE = 0.02;
/**
 * Minimum cumulative AI population (millions of digital workers/etc.) before any
 * incident can fire. Keeps the lever quiet in early game when there's little
 * AI deployed and incidents would feel arbitrary.
 */
export const SAFETY_INCIDENT_MIN_GLOBAL_AI_POPULATION = 1_000_000;

interface SafetyIncidentDeps {
    /** Optional override RNG for deterministic tests; defaults to a per-tick seeded RNG. */
    randomSource?: () => number;
}

interface SafetyIncidentResult {
    fired: boolean;
    probabilityRolled?: number;
    threshold?: number;
    severityMultiplier?: number;
    brandLoss?: number;
    fearBump?: number;
    regulatoryTighten?: number;
}

function isAiContextActive(state: GameState): boolean {
    const total = state.macro?.globalAIPopulation?.total ?? 0;
    if (total >= SAFETY_INCIDENT_MIN_GLOBAL_AI_POPULATION) return true;
    const milestones = state.macro?.achievedMilestones ?? [];
    return milestones.includes('advanced_llms') || milestones.length > 0;
}

/**
 * Run the weekly AI-safety-incident roll for a single company. No-op when:
 *   - the company is not active
 *   - the AI context is not yet "live" (early game gate)
 *   - the dice roll falls above the hazard threshold
 *
 * Returns a structured result for tests/diagnostics.
 */
export function rollAiSafetyIncident(
    company: Company,
    state: GameState,
    deps: SafetyIncidentDeps = {}
): SafetyIncidentResult {
    if (company.status !== 'active') return { fired: false };
    if (!isAiContextActive(state)) return { fired: false };

    const safetyScore = company.safetyScore ?? 0;
    const probabilityMult = safetyIncidentProbabilityMultiplier(safetyScore);
    const threshold = SAFETY_INCIDENT_BASE_WEEKLY_PROBABILITY * probabilityMult;

    const random =
        deps.randomSource ??
        (() => {
            const isoWeek = new Date(state.currentDate).toISOString().slice(0, 10);
            const rng = new RandomNumberGenerator(`ai-safety-incident-${company.id}-${isoWeek}`);
            return rng.next();
        });
    const roll = random();

    if (roll >= threshold) {
        return { fired: false, probabilityRolled: roll, threshold };
    }

    const severityMult = safetyIncidentSeverityMultiplier(safetyScore);
    const brandLoss = SAFETY_INCIDENT_BRAND_PENALTY_BASE * severityMult;
    const fearBump = SAFETY_INCIDENT_FEAR_BUMP_BASE * severityMult;
    const regulatoryTighten = SAFETY_INCIDENT_REGULATORY_TIGHTEN_BASE * severityMult;

    company.brandStrength = Math.max(0, (company.brandStrength ?? 0) - brandLoss);

    if (state.macro) {
        state.macro.fearIndex = Math.max(0, Math.min(100, (state.macro.fearIndex ?? 0) + fearBump));
        const regEnv = state.macro.regulatoryEnvironment;
        if (regEnv && company.industry in regEnv) {
            const current = regEnv[company.industry] ?? 0;
            regEnv[company.industry] = Math.max(0, Math.min(1, current + regulatoryTighten));
        }
    }

    appendEvent(state, {
        id: uuidv4(),
        type: 'ai_safety_incident',
        timestamp: new Date(state.currentDate),
        title: `AI safety incident at ${company.name}`,
        description: `Severity multiplier ${severityMult.toFixed(2)} (safety score ${safetyScore.toFixed(1)}). Brand -${brandLoss.toFixed(1)}, fear +${fearBump.toFixed(2)}, regulation +${regulatoryTighten.toFixed(3)}.`,
        severity: severityMult > 0.7 ? 4 : severityMult > 0.4 ? 3 : 2,
        companyId: company.id,
        companyName: company.name,
        isGood: false,
        data: {
            safetyScore,
            severityMultiplier: severityMult,
            brandLoss,
            fearBump,
            regulatoryTighten,
            industry: company.industry
        }
    });

    return {
        fired: true,
        probabilityRolled: roll,
        threshold,
        severityMultiplier: severityMult,
        brandLoss,
        fearBump,
        regulatoryTighten
    };
}
