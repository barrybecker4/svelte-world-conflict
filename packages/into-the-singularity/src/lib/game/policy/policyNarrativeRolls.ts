import type { RandomNumberGenerator } from 'multiplayer-framework/shared';
import type { GameState } from '../types';
import type { EventDuration } from '../types/events/effects';
import { queueCascadeEvent } from '../events/eventCascades';
import { getResolvedPolicyOutcome } from './policyOutcomeLedger';

function hasEventQueuedOrOccurred(state: GameState, eventId: string): boolean {
    const occurred = state.macro.occurredEventIds ?? [];
    if (occurred.includes(eventId)) return true;
    return (state.macro.pendingCascades ?? []).some(p => p.eventId === eventId);
}

function policyOutcomeIs(state: GameState, decisionId: string, outcome: 'yes' | 'no'): boolean {
    return getResolvedPolicyOutcome(state.macro, decisionId) === outcome;
}

function queueIfRollPasses(
    state: GameState,
    eventId: string,
    chance: number,
    delay: EventDuration,
    simulationRng?: RandomNumberGenerator
): void {
    if (hasEventQueuedOrOccurred(state, eventId)) return;
    const roll = simulationRng ? simulationRng.next() : Math.random();
    if (roll >= chance) return;
    queueCascadeEvent({ targetEvent: eventId, delay }, state);
}

/**
 * One-time narrative rolls after a policy question resolves (outcome already on ledger).
 */
export function rollPolicyNarrativeCascades(
    state: GameState,
    questionId: string,
    outcome: 'yes' | 'no',
    simulationRng?: RandomNumberGenerator
): void {
    const macro = state.macro;
    const milestones = macro.achievedMilestones ?? [];

    if (questionId === 'ai_political_office' && outcome === 'yes') {
        queueIfRollPasses(state, 'ai_world_government', 0.5, { type: 'weeks', count: 2 }, simulationRng);
    }

    if (questionId === 'ai_ethical_lethal_decisions' && outcome === 'yes') {
        queueIfRollPasses(state, 'ai_world_government', 0.1, { type: 'weeks', count: 3 }, simulationRng);
    }

    if (questionId === 'mind_upload_continuation' && outcome === 'yes') {
        let chance = 0.38;
        if (policyOutcomeIs(state, 'energy_limits', 'yes')) {
            chance *= 1.35;
        }
        queueIfRollPasses(
            state,
            'uploaded_legacy_energy_struggle',
            Math.min(0.95, chance),
            {
                type: 'months',
                count: 2
            },
            simulationRng
        );
    }

    if (questionId === 'planetary_governance' && outcome === 'yes' && milestones.includes('mars_colony')) {
        queueIfRollPasses(state, 'planetary_independence_war', 0.3, { type: 'months', count: 8 }, simulationRng);
    }

    if (questionId === 'off_earth_humans' && outcome === 'yes' && milestones.includes('mars_terraforming')) {
        queueIfRollPasses(state, 'planetary_independence_war', 0.1, { type: 'months', count: 10 }, simulationRng);
    }

    if (questionId === 'terraforming' && outcome === 'yes' && milestones.includes('mars_colony')) {
        queueIfRollPasses(state, 'mars_regional_ownership_war', 0.6, { type: 'months', count: 6 }, simulationRng);
    }

    if (questionId === 'celestial_ownership' && outcome === 'yes' && milestones.includes('mars_colony')) {
        queueIfRollPasses(state, 'mars_regional_ownership_war', 0.2, { type: 'months', count: 7 }, simulationRng);
    }

    if (questionId === 'celestial_ownership' && outcome === 'yes' && milestones.includes('orbital_datacenters')) {
        queueIfRollPasses(state, 'asteroid_company_fiefdoms', 0.25, { type: 'months', count: 5 }, simulationRng);
    }

    if (
        (questionId === 'terraforming' || questionId === 'protect_microbial_life') &&
        outcome === 'yes' &&
        milestones.includes('mars_colony')
    ) {
        queueIfRollPasses(state, 'mars_red_green_civil_war', 0.26, { type: 'months', count: 5 }, simulationRng);
    }
}

/**
 * When a global tech milestone is first achieved, roll delayed narratives that depend on both milestone and policy.
 */
export function rollPolicyNarrativesForNewMilestone(
    state: GameState,
    milestoneId: string,
    simulationRng?: RandomNumberGenerator
): void {
    if (milestoneId === 'mars_colony') {
        if (policyOutcomeIs(state, 'planetary_governance', 'yes')) {
            queueIfRollPasses(state, 'planetary_independence_war', 0.3, { type: 'months', count: 8 }, simulationRng);
        }
        if (policyOutcomeIs(state, 'terraforming', 'yes')) {
            queueIfRollPasses(state, 'mars_regional_ownership_war', 0.6, { type: 'months', count: 6 }, simulationRng);
        }
        if (policyOutcomeIs(state, 'celestial_ownership', 'yes')) {
            queueIfRollPasses(state, 'mars_regional_ownership_war', 0.2, { type: 'months', count: 7 }, simulationRng);
        }
        if (policyOutcomeIs(state, 'protect_microbial_life', 'yes') || policyOutcomeIs(state, 'terraforming', 'yes')) {
            queueIfRollPasses(state, 'mars_red_green_civil_war', 0.28, { type: 'months', count: 4 }, simulationRng);
        }
    }

    if (milestoneId === 'mars_terraforming' && policyOutcomeIs(state, 'off_earth_humans', 'yes')) {
        queueIfRollPasses(state, 'planetary_independence_war', 0.1, { type: 'months', count: 10 }, simulationRng);
    }
}
