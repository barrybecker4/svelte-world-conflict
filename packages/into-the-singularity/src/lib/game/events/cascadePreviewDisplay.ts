import type { BlackSwanEvent, EventDuration } from '../types';
import { BLACK_SWAN_EVENTS } from './eventCatalog';

export type CascadePreviewMode = 'exclusive' | 'independent';

export interface CascadePreviewRow {
    targetId: string;
    targetName: string;
    delayLabel: string;
    /** Bar width 0–100 on a full scale: exclusive = percent of total cascade weight; independent = ~roll chance % */
    barPercent: number;
    /** Short label for rough weight (rounded, not exact simulation output) */
    weightLabel: string;
}

export interface CascadePreviewDisplay {
    mode: CascadePreviewMode;
    rows: CascadePreviewRow[];
}

function resolveTargetName(targetEventId: string): string {
    return BLACK_SWAN_EVENTS.find(e => e.id === targetEventId)?.name ?? targetEventId;
}

export function formatCascadeDelay(duration: EventDuration): string {
    switch (duration.type) {
        case 'instant':
            return 'soon';
        case 'days':
            return duration.count === 1 ? 'in ~1 day' : `in ~${duration.count} days`;
        case 'weeks':
            return duration.count === 1 ? 'in ~1 week' : `in ~${duration.count} weeks`;
        case 'months':
            return duration.count === 1 ? 'in ~1 month' : `in ~${duration.count} months`;
        case 'years':
            return duration.count === 1 ? 'in ~1 year' : `in ~${duration.count} years`;
        case 'years_random':
            return duration.min === duration.max
                ? `in ~${duration.min} years`
                : `in ~${duration.min}–${duration.max} years`;
        default:
            return 'later';
    }
}

function roundRoughPercent(p: number): number {
    if (!Number.isFinite(p) || p <= 0) return 0;
    const r = Math.round(p / 5) * 5;
    return Math.min(100, Math.max(5, r));
}

function buildExclusiveRows(definition: BlackSwanEvent): CascadePreviewRow[] {
    const triggers = definition.cascadeTriggers;
    const totalWeight = triggers.reduce((sum, c) => sum + c.probability, 0);
    if (totalWeight <= 0) return [];

    return triggers.map(t => {
        const sharePct = (t.probability / totalWeight) * 100;
        const rounded = roundRoughPercent(sharePct);
        return {
            targetId: t.targetEvent,
            targetName: resolveTargetName(t.targetEvent),
            delayLabel: formatCascadeDelay(t.delay),
            barPercent: sharePct,
            weightLabel: `~${rounded}% relative`
        };
    });
}

function buildIndependentRows(definition: BlackSwanEvent): CascadePreviewRow[] {
    const triggers = definition.cascadeTriggers;
    return triggers.map(t => {
        const pct = t.probability * 100;
        const rounded = roundRoughPercent(pct);
        return {
            targetId: t.targetEvent,
            targetName: resolveTargetName(t.targetEvent),
            delayLabel: formatCascadeDelay(t.delay),
            barPercent: pct,
            weightLabel: `~${rounded}% chance`
        };
    });
}

/**
 * Build UI-ready cascade branch info from a catalog definition (no RNG, no pending queue).
 */
export function getCascadePreviewDisplay(definition: BlackSwanEvent | undefined): CascadePreviewDisplay | null {
    if (!definition || definition.cascadeTriggers.length === 0) {
        return null;
    }
    const mode: CascadePreviewMode = definition.cascadeMode === 'exclusive' ? 'exclusive' : 'independent';
    const rows = mode === 'exclusive' ? buildExclusiveRows(definition) : buildIndependentRows(definition);
    if (rows.length === 0) {
        return null;
    }
    return { mode, rows };
}
