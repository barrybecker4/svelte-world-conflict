// Black Swan Events Catalog

import type { BlackSwanEvent } from '../types';
import { BLACK_SWAN_EVENTS } from './eventDefinitions';

export { BLACK_SWAN_EVENTS };

/** Events that do not occur under Bitcoin standard (no fiat inflation/debt, or adoption already achieved). */
export const EVENTS_DISABLED_UNDER_BITCOIN_STANDARD: readonly string[] = [
    'inflation_spike',
    'sovereign_debt_crisis',
    'financial_crisis',
    'nation_btc_reserve',
    'nation_btc_legal_tender'
];

/** Minimum unemployment rate (0–1) required for the unemployment-based event prerequisite (e.g. civil_unrest). */
const UNEMPLOYMENT_PREREQ_THRESHOLD = 0.16;

/**
 * Return true if a single prerequisite is met.
 * Special case: unemployment_16 requires macro.unemploymentRate >= UNEMPLOYMENT_PREREQ_THRESHOLD.
 * Otherwise the prereq is treated as a tech milestone id.
 */
export function prerequisiteMet(
    prereq: string,
    macro: { achievedMilestones: string[]; unemploymentRate: number }
): boolean {
    if (prereq === 'unemployment_16') {
        return macro.unemploymentRate >= UNEMPLOYMENT_PREREQ_THRESHOLD;
    }
    return macro.achievedMilestones.includes(prereq);
}

/**
 * Get all events that match prerequisites and are allowed under the current monetary standard.
 * Under Bitcoin standard, fiat/debt events and BTC adoption events are excluded.
 */
export function getAvailableEvents(
    macro: {
        achievedMilestones: string[];
        unemploymentRate: number;
        monetaryStandard?: 'fiat' | 'transitional' | 'bitcoin';
    },
    gameYear: number
): BlackSwanEvent[] {
    return BLACK_SWAN_EVENTS.filter(event => {
        if (macro.monetaryStandard === 'bitcoin' && EVENTS_DISABLED_UNDER_BITCOIN_STANDARD.includes(event.id)) {
            return false;
        }
        if (!event.prerequisites) return true;
        return event.prerequisites.every(prereq => prerequisiteMet(prereq, macro));
    });
}
