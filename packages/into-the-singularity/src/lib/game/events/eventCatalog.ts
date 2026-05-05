// Black Swan Events Catalog

import type { MonetaryStandard } from '../types/core';
import type { BlackSwanEvent } from '../types';
import { getResolvedPolicyOutcome, type PolicyOutcomeReadableMacro } from '../policy/policyOutcomeLedger';
import { BLACK_SWAN_EVENTS } from './definitions';

export { BLACK_SWAN_EVENTS };

/** Minimum unemployment rate (0–1) required for the unemployment-based event prerequisite (e.g. civil_unrest). */
const UNEMPLOYMENT_PREREQ_THRESHOLD = 0.16;

export interface PrerequisiteMacro {
    achievedMilestones: string[];
    unemploymentRate: number;
    inflationRate?: number;
    debtToGdp?: number;
    /** When set, treated like `bitcoin_standard` in occurredEventIds for blocker checks (save/sync edge cases). */
    monetaryStandard?: MonetaryStandard;
    /** Policy decisions by question id; used to block events when blockedByPolicy matches. */
    policyDecisions?: Map<string, { outcome: 'yes' | 'no' }>;
    /** Survives pruning of `policyDecisions`; used with it for policy lookups. */
    policyOutcomeLedger?: Map<string, 'yes' | 'no'>;
}

/**
 * Return true if a single prerequisite is met.
 * Special cases:
 * - unemployment_16: macro.unemploymentRate >= 0.16
 * - inflation_15: macro.inflationRate > 0.15
 * - inflation_20: macro.inflationRate >= 0.20
 * - debt_to_gdp_1: macro.debtToGdp > 1.0
 * Otherwise the prereq is treated as a tech milestone id.
 */
export function prerequisiteMet(prereq: string, macro: PrerequisiteMacro): boolean {
    if (prereq === 'unemployment_16') {
        return macro.unemploymentRate >= UNEMPLOYMENT_PREREQ_THRESHOLD;
    }
    if (prereq === 'inflation_15') {
        return (macro.inflationRate ?? 0) > 0.15;
    }
    if (prereq === 'inflation_20') {
        return (macro.inflationRate ?? 0) >= 0.2;
    }
    if (prereq === 'debt_to_gdp_1') {
        return (macro.debtToGdp ?? 0) > 1.0;
    }
    return macro.achievedMilestones.includes(prereq);
}

/**
 * Get all events that can be considered for a **new random roll**: prerequisites met, not blocked by
 * occurred events, and — unless `repeatable` is true — not already listed in `occurredEventIds`.
 */
/** Event IDs that block other events; must be preserved when pruning occurredEventIds. */
const BLOCKER_EVENT_IDS = new Set(BLACK_SWAN_EVENTS.flatMap(e => e.blockedByEvents ?? []));

export function getBlockerEventIds(): Set<string> {
    return BLOCKER_EVENT_IDS;
}

/** True if a blocker id is satisfied by occurred events or by macro (e.g. Bitcoin standard in effect). */
export function blockerIsActive(
    blockedEventId: string,
    occurredEventIds: string[],
    monetaryStandard: MonetaryStandard | undefined
): boolean {
    if (occurredEventIds.includes(blockedEventId)) return true;
    if (blockedEventId === 'bitcoin_standard' && monetaryStandard === 'bitcoin') return true;
    return false;
}

function isBlockedByPolicy(event: BlackSwanEvent, macro: PrerequisiteMacro): boolean {
    if (!event.blockedByPolicy?.length) return false;
    const policyDecisions = macro.policyDecisions ?? new Map<string, { outcome: 'yes' | 'no' }>();
    const readable = { policyDecisions, policyOutcomeLedger: macro.policyOutcomeLedger } as PolicyOutcomeReadableMacro;
    if (!policyDecisions.size && !(macro.policyOutcomeLedger?.size ?? 0)) return false;
    return event.blockedByPolicy.some(b => getResolvedPolicyOutcome(readable, b.decisionId) === b.outcome);
}

export function isBlockedByAchievedMilestones(event: BlackSwanEvent, achievedMilestones: string[]): boolean {
    if (!event.blockedWhenMilestones?.length) return false;
    return event.blockedWhenMilestones.some(m => achievedMilestones.includes(m));
}

/**
 * Product of all policy modifiers that match current decisions. Used to scale roll probability.
 * Returns 1.0 if no modifiers or no policy decisions.
 */
export function getPolicyProbabilityMultiplier(event: BlackSwanEvent, macro: PrerequisiteMacro | undefined): number {
    if (!event.probabilityModifiersFromPolicy?.length) return 1;
    if (!macro) return 1;
    const policyDecisions = macro.policyDecisions ?? new Map<string, { outcome: 'yes' | 'no' }>();
    const hasAny = policyDecisions.size > 0 || (macro.policyOutcomeLedger?.size ?? 0) > 0;
    if (!hasAny) return 1;
    const readable = { policyDecisions, policyOutcomeLedger: macro.policyOutcomeLedger } as PolicyOutcomeReadableMacro;
    let product = 1;
    for (const mod of event.probabilityModifiersFromPolicy) {
        if (getResolvedPolicyOutcome(readable, mod.decisionId) === mod.outcome) {
            product *= mod.multiplier;
        }
    }
    return product;
}

export function getAvailableEvents(macro: PrerequisiteMacro & { occurredEventIds?: string[] }): BlackSwanEvent[] {
    const occurredEventIds = macro.occurredEventIds ?? [];
    return BLACK_SWAN_EVENTS.filter(event => {
        if (!event.repeatable && occurredEventIds.includes(event.id)) {
            return false;
        }
        if (
            event.blockedByEvents &&
            event.blockedByEvents.some(id => blockerIsActive(id, occurredEventIds, macro.monetaryStandard))
        ) {
            return false;
        }
        if (
            event.requiredOccurredEvents?.length &&
            !event.requiredOccurredEvents.every(id => occurredEventIds.includes(id))
        ) {
            return false;
        }
        if (isBlockedByPolicy(event, macro)) return false;
        if (isBlockedByAchievedMilestones(event, macro.achievedMilestones)) return false;
        if (!event.prerequisites) return true;
        return event.prerequisites.every(prereq => prerequisiteMet(prereq, macro));
    });
}
