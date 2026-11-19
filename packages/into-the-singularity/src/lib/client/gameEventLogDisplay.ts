import type { GameEvent } from '#lib/game/types.js';
    import { getMilestone, descriptionWithMilestoneRamifications } from '#lib/game/techTree/techTree.js';
import { BLACK_SWAN_EVENTS } from '#lib/game/events/definitions/index.js';
import { POLICY_QUESTIONS } from '#lib/game/policy/policyQuestions.js';
import {
    buildMultiplierEventLinesFromEventEffects,
    buildMultiplierEventLinesFromTechEffects,
    buildPolicyDeclaredMultiplierLines
} from '#lib/game/macro/multiplierFeedback.js';
import {
    getPolicyResolvedAftermathCardFields,
    type PolicyResolvedAftermathCardFields
} from '#lib/game/policy/policyAftermath.js';

/**
 * Shared display title for event log rows (Events page, game recap timeline, etc.).
 */
export function getGameEventLogTitle(event: GameEvent): string {
    const d = event.data as Record<string, unknown> | undefined;
    switch (event.type) {
        case 'tech_unlock':
            if (d?.milestone && typeof d.milestone === 'string') {
                return getMilestone(d.milestone)?.name ?? d.milestone;
            }
            break;
        case 'patent_discovered':
            return event.title;
        case 'policy_resolved':
            if (d?.questionText && typeof d.questionText === 'string' && d?.outcome) {
                return `${d.questionText} ${String(d.outcome).toUpperCase()}`;
            }
            break;
    }
    return event.title;
}

/**
 * Main narrative text for an event without multiplier appendix (for UI next to {@link PolicyAftermathCard}).
 */
export function getGameEventLogBodyDescription(event: GameEvent): string {
    const d = event.data as Record<string, unknown> | undefined;
    switch (event.type) {
        case 'tech_unlock':
            if (d?.milestone && typeof d.milestone === 'string') {
                const m = getMilestone(d.milestone);
                if (m) return descriptionWithMilestoneRamifications(m.description, m);
            }
            break;
        case 'patent_discovered':
            return event.description;
        case 'policy_resolved':
            if (typeof d?.aftermathSummary === 'string' && d.aftermathSummary.trim()) {
                return d.aftermathSummary;
            }
            if (d?.consequence && typeof d.consequence === 'string') {
                return d.consequence;
            }
            break;
    }
    return event.description;
}

/**
 * Shared display description for event log rows (includes multiplier appendix for search / plain fallback).
 */
export function getGameEventLogDescription(event: GameEvent): string {
    return appendMultiplierDetails(getGameEventLogBodyDescription(event), getMultiplierDetailsLines(event));
}

function appendMultiplierDetails(base: string, lines: string[]): string {
    if (!lines.length) return base;
    return `${base}\nMultiplier impacts: ${lines.join('; ')}`;
}

/** Compact multiplier lines (same strings shown in cyan on the policy-style aftermath card). */
export function getMultiplierDetailsLines(event: GameEvent): string[] {
    const d = event.data as Record<string, unknown> | undefined;
    const fromData = Array.isArray(d?.multiplierEffects)
        ? d.multiplierEffects.filter((line): line is string => typeof line === 'string')
        : [];
    if (fromData.length > 0) return fromData;

    if (event.type === 'black_swan' || event.type === 'world_event') {
        const eventId = typeof d?.eventId === 'string' ? d.eventId : null;
        if (!eventId) return [];
        const def = BLACK_SWAN_EVENTS.find(entry => entry.id === eventId);
        return def ? buildMultiplierEventLinesFromEventEffects(def.primaryEffects) : [];
    }

    if (event.type === 'tech_unlock') {
        const milestoneId = typeof d?.milestone === 'string' ? d.milestone : null;
        if (!milestoneId) return [];
        const milestone = getMilestone(milestoneId);
        return milestone ? buildMultiplierEventLinesFromTechEffects(milestone.effects) : [];
    }

    if (event.type === 'policy_resolved') {
        const questionId = typeof d?.questionId === 'string' ? d.questionId : null;
        const outcome = d?.outcome === 'yes' || d?.outcome === 'no' ? d.outcome : null;
        if (!questionId || !outcome) return [];
        const question = POLICY_QUESTIONS.find(entry => entry.id === questionId);
        return question ? buildPolicyDeclaredMultiplierLines(question, outcome) : [];
    }

    return [];
}

/**
 * When non-null, render with {@link PolicyAftermathCard} (policy rows, or Black Swan / Tech Unlock multiplier blocks).
 */
export function getEventLogAftermathCardFields(event: GameEvent): PolicyResolvedAftermathCardFields | null {
    if (event.type === 'policy_resolved') {
        return getPolicyResolvedAftermathCardFields(event.data as Record<string, unknown> | undefined);
    }
    const lines = getMultiplierDetailsLines(event);
    if (!lines.length) return null;
    if (event.type === 'black_swan' || event.type === 'world_event' || event.type === 'tech_unlock') {
        return {
            consequence: '',
            hints: [],
            industryLine: '',
            multiplierEffects: lines
        };
    }
    return null;
}
