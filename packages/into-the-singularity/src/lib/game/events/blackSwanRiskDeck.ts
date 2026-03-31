import type { BlackSwanEvent, GameState } from '../types';
import { BLACK_SWAN_GRACE_PERIOD_DAYS, DAYS_PER_YEAR } from '../constants/gameConstants';
import { getAvailableEvents, getPolicyProbabilityMultiplier } from './eventCatalog';
import { getInflationBasedProbabilityMultiplier } from './inflationProbabilityModifiers';
import { isEventActive, isPastGracePeriod } from './processor/core';

/** Default number of events shown in the World page risk outlook panel. */
export const DEFAULT_BLACK_SWAN_RISK_DECK_LIMIT = 8;

export function getAvailableEventsForCurrentState(state: GameState): BlackSwanEvent[] {
    const context = {
        achievedMilestones: state.macro.achievedMilestones,
        unemploymentRate: state.macro.unemploymentRate,
        inflationRate: state.macro.inflationRate,
        debtToGdp: state.macro.debtToGdp,
        occurredEventIds: state.macro.occurredEventIds ?? [],
        policyDecisions: state.macro.policyDecisions
    };
    return getAvailableEvents(context);
}

export function computeAdjustedDailyBlackSwanProbability(event: BlackSwanEvent, state: GameState): number {
    const policyMultiplier = getPolicyProbabilityMultiplier(event, state.macro.policyDecisions);
    const inflationMultiplier = getInflationBasedProbabilityMultiplier(event, state);
    const adjustedProbability =
        event.baseProbability * state.config.blackSwanMultiplier * policyMultiplier * inflationMultiplier;
    return adjustedProbability / DAYS_PER_YEAR;
}

export interface BlackSwanRiskDeckEntry {
    id: string;
    name: string;
    dailyProbability: number;
    adjustedAnnualProbability: number;
    policyMultiplier: number;
    inflationMultiplier: number;
}

export type BlackSwanRiskDeckResult =
    | { phase: 'grace'; gracePeriodDays: number; entries: [] }
    | { phase: 'active'; entries: BlackSwanRiskDeckEntry[] };

export function getBlackSwanRiskDeck(state: GameState, opts: { limit: number }): BlackSwanRiskDeckResult {
    if (!isPastGracePeriod(state)) {
        return { phase: 'grace', gracePeriodDays: BLACK_SWAN_GRACE_PERIOD_DAYS, entries: [] };
    }
    const availableEvents = getAvailableEventsForCurrentState(state);
    const rows: BlackSwanRiskDeckEntry[] = [];
    for (const event of availableEvents) {
        if (isEventActive(state, event.id)) continue;
        const policyMultiplier = getPolicyProbabilityMultiplier(event, state.macro.policyDecisions);
        const inflationMultiplier = getInflationBasedProbabilityMultiplier(event, state);
        const adjustedAnnualProbability =
            event.baseProbability * state.config.blackSwanMultiplier * policyMultiplier * inflationMultiplier;
        const dailyProbability = adjustedAnnualProbability / DAYS_PER_YEAR;
        if (dailyProbability <= 0) continue;
        rows.push({
            id: event.id,
            name: event.name,
            dailyProbability,
            adjustedAnnualProbability,
            policyMultiplier,
            inflationMultiplier
        });
    }
    rows.sort((a, b) => b.dailyProbability - a.dailyProbability);
    return {
        phase: 'active',
        entries: rows.slice(0, opts.limit)
    };
}
