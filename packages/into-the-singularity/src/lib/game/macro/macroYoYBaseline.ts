import type { MacroHistoryEntry, MacroHistorySnapshot } from '#lib/game/types.js';
import { deserializeDate } from '#lib/game/utils/serializationUtils.js';

export type YearAgoBaselineOptions = {
    /** Prefer the latest entry on or before the one-year cutoff whose indicators include this field (for newer snapshot fields). */
    requireIndicatorField?: keyof MacroHistorySnapshot;
};

function indicatorHasField(ind: MacroHistorySnapshot, field: keyof MacroHistorySnapshot): boolean {
    const v = ind[field];
    if (v === undefined || v === null) return false;
    if (typeof v === 'number') return Number.isFinite(v);
    if (typeof v === 'string') return v.length > 0;
    return true;
}

/**
 * Latest macro history entry with date on or before `currentDate` minus one calendar year.
 * History need not be pre-sorted.
 */
export function findYearAgoBaselineEntry(
    history: MacroHistoryEntry[],
    currentDate: Date,
    options?: YearAgoBaselineOptions
): MacroHistoryEntry | null {
    if (history.length === 0) return null;
    const end = deserializeDate(currentDate);
    const target = new Date(end);
    target.setFullYear(target.getFullYear() - 1);

    const field = options?.requireIndicatorField;

    let best: MacroHistoryEntry | null = null;
    let bestTime = -Infinity;
    for (const e of history) {
        const t = deserializeDate(e.date).getTime();
        if (t > target.getTime()) continue;
        if (field != null && !indicatorHasField(e.indicators, field)) continue;
        if (t >= bestTime) {
            best = e;
            bestTime = t;
        }
    }
    return best;
}
