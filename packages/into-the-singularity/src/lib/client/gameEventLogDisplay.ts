import type { GameEvent } from '$lib/game/types';
import { getMilestone, getMilestoneRamifications } from '$lib/game/techTree/techTree';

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
 * Shared display description for event log rows (search text, fallback when no structured policy card).
 */
export function getGameEventLogDescription(event: GameEvent): string {
    const d = event.data as Record<string, unknown> | undefined;
    switch (event.type) {
        case 'tech_unlock':
            if (d?.milestone && typeof d.milestone === 'string') {
                const m = getMilestone(d.milestone);
                if (m) return m.description + getMilestoneRamifications(m);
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
