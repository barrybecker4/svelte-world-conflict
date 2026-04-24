import type { BlackSwanEvent, GameState } from '../types';
import { BLACK_SWAN_GRACE_PERIOD_DAYS, DAYS_PER_YEAR } from '../constants/gameConstants';
import { getAvailableEvents, getPolicyProbabilityMultiplier } from './eventCatalog';
import { getInflationBasedProbabilityMultiplier } from './inflationProbabilityModifiers';
import { getContextProbabilityMultiplier } from './eventContextProbabilityModifiers';
import { isEventActive, isPastGracePeriod } from './processor/core';
import { DYSTOPIA_CASCADE_EVENT_IDS } from './definitions/dystopiaCascadeEvents';

function negativeOutcomeRollMultiplier(event: BlackSwanEvent, state: GameState): number {
    return DYSTOPIA_CASCADE_EVENT_IDS.has(event.id) ? state.config.negativeOutcomeBias : 1;
}

/** Default number of events shown in the World page risk outlook panel. */
export const DEFAULT_BLACK_SWAN_RISK_DECK_LIMIT = 7;

export function getAvailableEventsForCurrentState(state: GameState): BlackSwanEvent[] {
    const context = {
        achievedMilestones: state.macro.achievedMilestones,
        unemploymentRate: state.macro.unemploymentRate,
        inflationRate: state.macro.inflationRate,
        debtToGdp: state.macro.debtToGdp,
        monetaryStandard: state.macro.monetaryStandard,
        occurredEventIds: state.macro.occurredEventIds ?? [],
        policyDecisions: state.macro.policyDecisions,
        policyOutcomeLedger: state.macro.policyOutcomeLedger
    };
    return getAvailableEvents(context);
}

export function computeAdjustedDailyBlackSwanProbability(event: BlackSwanEvent, state: GameState): number {
    const policyMultiplier = getPolicyProbabilityMultiplier(event, state.macro);
    const inflationMultiplier = getInflationBasedProbabilityMultiplier(event, state);
    const contextMultiplier = getContextProbabilityMultiplier(event, state);
    const adjustedProbability =
        event.baseProbability *
        state.config.blackSwanMultiplier *
        policyMultiplier *
        inflationMultiplier *
        contextMultiplier *
        negativeOutcomeRollMultiplier(event, state);
    return adjustedProbability / DAYS_PER_YEAR;
}

export interface BlackSwanRiskDeckEntry {
    id: string;
    name: string;
    dailyProbability: number;
    adjustedAnnualProbability: number;
    policyMultiplier: number;
    inflationMultiplier: number;
    contextMultiplier: number;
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
        const policyMultiplier = getPolicyProbabilityMultiplier(event, state.macro);
        const inflationMultiplier = getInflationBasedProbabilityMultiplier(event, state);
        const contextMultiplier = getContextProbabilityMultiplier(event, state);
        const adjustedAnnualProbability =
            event.baseProbability *
            state.config.blackSwanMultiplier *
            policyMultiplier *
            inflationMultiplier *
            contextMultiplier *
            negativeOutcomeRollMultiplier(event, state);
        const dailyProbability = adjustedAnnualProbability / DAYS_PER_YEAR;
        if (dailyProbability <= 0) continue;
        rows.push({
            id: event.id,
            name: event.name,
            dailyProbability,
            adjustedAnnualProbability,
            policyMultiplier,
            inflationMultiplier,
            contextMultiplier
        });
    }
    rows.sort((a, b) => b.dailyProbability - a.dailyProbability);
    return {
        phase: 'active',
        entries: rows.slice(0, opts.limit)
    };
}
