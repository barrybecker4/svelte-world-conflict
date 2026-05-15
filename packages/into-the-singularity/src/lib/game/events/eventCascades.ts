// Cascade trigger queueing (exclusive vs independent)

import type { RandomNumberGenerator } from 'multiplayer-framework/shared';
import type { GameState, BlackSwanEvent, CascadeMacroConditions, CascadeTrigger, MacroState } from '../types';
import {
    getBtcTransitionInflationReliefTier,
    inflationSpikeCascadeMultiplier
} from '../macro/btcTransitionInflationRelief';
import { getResolvedPolicyOutcome } from '../policy/policyOutcomeLedger';
import { addDays, calculateEndDate } from '../utils/dateUtils';
import { DYSTOPIA_CASCADE_EVENT_IDS } from './definitions/dystopiaCascadeEvents';

/** Exported for tests; true when parent or target is in the dystopia cascade catalog. */
export function cascadeUsesNegativeOutcomeBias(parent: BlackSwanEvent, c: CascadeTrigger): boolean {
    return DYSTOPIA_CASCADE_EVENT_IDS.has(parent.id) || DYSTOPIA_CASCADE_EVENT_IDS.has(c.targetEvent);
}

export function cascadeMacroConditionsHold(predicate: CascadeMacroConditions | undefined, macro: MacroState): boolean {
    if (!predicate) return true;
    const u = macro.unemploymentRate;
    const inflation = macro.inflationRate;
    const pol = macro.politicalStability;
    const fear = macro.fearIndex;
    const btcAdopt = macro.bitcoinAdoption;
    if (predicate.minUnemploymentRate != null && u < predicate.minUnemploymentRate) return false;
    if (predicate.maxUnemploymentRate != null && u > predicate.maxUnemploymentRate) return false;
    if (predicate.minInflationRate != null && inflation < predicate.minInflationRate) return false;
    if (predicate.maxInflationRate != null && inflation > predicate.maxInflationRate) return false;
    if (predicate.minPoliticalStability != null && pol < predicate.minPoliticalStability) return false;
    if (predicate.maxPoliticalStability != null && pol > predicate.maxPoliticalStability) return false;
    if (predicate.minFearIndex != null && fear < predicate.minFearIndex) return false;
    if (predicate.maxFearIndex != null && fear > predicate.maxFearIndex) return false;
    if (predicate.minBitcoinAdoption != null && btcAdopt < predicate.minBitcoinAdoption) return false;
    if (predicate.maxBitcoinAdoption != null && btcAdopt > predicate.maxBitcoinAdoption) return false;
    if (predicate.monetaryStandards?.length) {
        if (!predicate.monetaryStandards.includes(macro.monetaryStandard)) return false;
    }
    return true;
}

function policyProductForTrigger(c: CascadeTrigger, state: GameState): number {
    const mods = c.weightMultipliersWhenPolicy;
    if (!mods?.length) return 1;
    const macro = state.macro;
    let product = 1;
    for (const m of mods) {
        if (getResolvedPolicyOutcome(macro, m.decisionId) === m.outcome) {
            product *= m.multiplier;
        }
    }
    return product;
}

function cascadeTriggerEligible(c: CascadeTrigger, state: GameState): boolean {
    const macro = state.macro;
    const milestones = macro.achievedMilestones ?? [];
    if (c.requiresAchievedMilestones?.length) {
        for (const id of c.requiresAchievedMilestones) {
            if (!milestones.includes(id)) return false;
        }
    }
    if (c.excludedWhenMilestones?.length) {
        for (const id of c.excludedWhenMilestones) {
            if (milestones.includes(id)) return false;
        }
    }
    if (c.requiresAllPolicies?.length) {
        for (const req of c.requiresAllPolicies) {
            if (getResolvedPolicyOutcome(macro, req.decisionId) !== req.outcome) return false;
        }
    }
    return cascadeMacroConditionsHold(c.requiresMacroConditions, macro);
}

export function filterEligibleCascadeTriggers(triggers: CascadeTrigger[], state: GameState): CascadeTrigger[] {
    return triggers.filter(c => cascadeTriggerEligible(c, state));
}

/** Exclusive-mode weight from dystopia bias only (no policy multipliers). */
export function scaledExclusiveCascadeWeight(parent: BlackSwanEvent, c: CascadeTrigger, bias: number): number {
    if (!cascadeUsesNegativeOutcomeBias(parent, c)) return c.probability;
    return c.probability * bias;
}

function btcTransitionInflationaryCascadeFactor(
    parent: BlackSwanEvent,
    c: CascadeTrigger,
    state: GameState | undefined
): number {
    if (!state) return 1;
    const targetsInflationSpike = c.targetEvent === 'inflation_spike';
    const targetsHyperFromSpike = c.targetEvent === 'hyperinflation' && parent.id === 'inflation_spike';
    if (!targetsInflationSpike && !targetsHyperFromSpike) return 1;
    return inflationSpikeCascadeMultiplier(getBtcTransitionInflationReliefTier(state.macro));
}

/** Exclusive pick weight including policy multipliers and dystopia bias. */
export function effectiveExclusiveCascadeWeight(parent: BlackSwanEvent, c: CascadeTrigger, state: GameState): number {
    const bias = state.config.negativeOutcomeBias;
    return (
        scaledExclusiveCascadeWeight(parent, c, bias) *
        policyProductForTrigger(c, state) *
        btcTransitionInflationaryCascadeFactor(parent, c, state)
    );
}

/** Independent-mode Bernoulli probability, capped at 1. */
export function scaledIndependentCascadeProbability(
    parent: BlackSwanEvent,
    c: CascadeTrigger,
    bias: number,
    state?: GameState
): number {
    const policyFactor = state ? policyProductForTrigger(c, state) : 1;
    let base = c.probability * policyFactor * btcTransitionInflationaryCascadeFactor(parent, c, state);
    if (!cascadeUsesNegativeOutcomeBias(parent, c)) return Math.min(1, base);
    return Math.min(1, base * bias);
}

function pickExclusiveCascade(
    parent: BlackSwanEvent,
    triggers: CascadeTrigger[],
    state: GameState,
    rng: RandomNumberGenerator,
    queueCascade: (cascade: CascadeTrigger, s: GameState) => void
): void {
    const eligible = filterEligibleCascadeTriggers(triggers, state);
    const totalWeight = eligible.reduce((sum, c) => sum + effectiveExclusiveCascadeWeight(parent, c, state), 0);
    if (totalWeight <= 0) return;
    const roll = rng.next() * totalWeight;
    let cumulative = 0;
    for (const cascadeTrigger of eligible) {
        cumulative += effectiveExclusiveCascadeWeight(parent, cascadeTrigger, state);
        if (roll <= cumulative) {
            queueCascade(cascadeTrigger, state);
            return;
        }
    }
}

function rollIndependentCascades(
    parent: BlackSwanEvent,
    triggers: CascadeTrigger[],
    state: GameState,
    rng: RandomNumberGenerator,
    queueCascade: (cascade: CascadeTrigger, s: GameState) => void
): void {
    const bias = state.config.negativeOutcomeBias;
    const eligible = filterEligibleCascadeTriggers(triggers, state);
    for (const cascadeTrigger of eligible) {
        if (rng.next() < scaledIndependentCascadeProbability(parent, cascadeTrigger, bias, state)) {
            queueCascade(cascadeTrigger, state);
        }
    }
}

export function queueCascadeEvent(
    cascade: Pick<CascadeTrigger, 'targetEvent' | 'delay' | 'delayJitterDays'>,
    state: GameState,
    rng?: RandomNumberGenerator
): void {
    const triggerDate = calculateEndDate(state.currentDate, cascade.delay);
    if (!triggerDate) return;
    let finalDate = triggerDate;
    const j = cascade.delayJitterDays;
    if (j != null && j > 0 && rng) {
        finalDate = addDays(triggerDate, rng.nextInt(-j, j));
    }
    state.macro.pendingCascades.push({
        eventId: cascade.targetEvent,
        triggerDate: finalDate
    });
}

export function queueCascadeTriggers(event: BlackSwanEvent, state: GameState, rng: RandomNumberGenerator): void {
    const doQueue = (c: CascadeTrigger, s: GameState) => queueCascadeEvent(c, s, rng);
    if (event.cascadeMode === 'exclusive' && event.cascadeTriggers.length > 0) {
        pickExclusiveCascade(event, event.cascadeTriggers, state, rng, doQueue);
        return;
    }
    rollIndependentCascades(event, event.cascadeTriggers, state, rng, doQueue);
}
