// Black Swan Events Catalog

import type { BlackSwanEvent } from '../types';
import { BLACK_SWAN_EVENTS } from './eventDefinitions';

export { BLACK_SWAN_EVENTS };

/** Minimum unemployment rate (0–1) required for the unemployment-based event prerequisite (e.g. civil_unrest). */
const UNEMPLOYMENT_PREREQ_THRESHOLD = 0.16;

export interface PrerequisiteMacro {
    achievedMilestones: string[];
    unemploymentRate: number;
    inflationRate?: number;
    debtToGdp?: number;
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
 * Get all events that match prerequisites and are not blocked by occurred events.
 */
/** Event IDs that block other events; must be preserved when pruning occurredEventIds. */
const BLOCKER_EVENT_IDS = new Set(
    BLACK_SWAN_EVENTS.flatMap(e => e.blockedByEvents ?? [])
);

export function getBlockerEventIds(): Set<string> {
    return BLOCKER_EVENT_IDS;
}

export function getAvailableEvents(
    macro: PrerequisiteMacro & { occurredEventIds?: string[] },
    _gameYear: number
): BlackSwanEvent[] {
    const occurredEventIds = macro.occurredEventIds ?? [];
    return BLACK_SWAN_EVENTS.filter(event => {
        if (
            event.blockedByEvents &&
            event.blockedByEvents.some(id => occurredEventIds.includes(id))
        ) {
            return false;
        }
        if (!event.prerequisites) return true;
        return event.prerequisites.every(prereq => prerequisiteMet(prereq, macro));
    });
}
