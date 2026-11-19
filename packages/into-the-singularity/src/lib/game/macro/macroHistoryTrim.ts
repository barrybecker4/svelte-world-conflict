/**
 * Trim macro history while preserving half-year anchors for multi-year charts.
 */

import type { MacroHistoryEntry } from '#lib/game/types.js';
import { deserializeDate } from '#lib/game/utils/serializationUtils.js';
import { RECENT_YEAR_DAYS } from '#lib/game/constants/gameConstants.js';

/** Half-year key: year * 2 + 0 (Jan–Jun) or 1 (Jul–Dec). */
export function getHalfYearKey(date: Date): number {
    return date.getFullYear() * 2 + Math.floor(date.getMonth() / 6);
}

/**
 * Trim macro history to maxEntries while preserving:
 * - One entry per half-year for the last 5 years (5-year chart).
 * - All entries in the last 365 days (Last Year chart 4-week buckets).
 * Remaining slots filled with newest entries older than 1 year.
 */
export function trimMacroHistoryPreservingHalfYearlyAnchors(
    history: MacroHistoryEntry[],
    currentDate: Date,
    maxEntries: number
): MacroHistoryEntry[] {
    const currentKey = getHalfYearKey(currentDate);
    const halfYearsNeeded = new Set<number>();
    for (let k = currentKey - 9; k <= currentKey; k++) {
        halfYearsNeeded.add(k);
    }

    const oneYearAgo = new Date(currentDate);
    oneYearAgo.setDate(oneYearAgo.getDate() - RECENT_YEAR_DAYS);
    const oneYearAgoTime = oneYearAgo.getTime();
    const currentTime = currentDate.getTime();

    const sortedByDate = [...history].sort(
        (a, b) =>
            deserializeDate(a.date as Date | string).getTime() - deserializeDate(b.date as Date | string).getTime()
    );
    const anchorsByHalfYear = new Map<number, MacroHistoryEntry>();
    for (const entry of sortedByDate) {
        const d = deserializeDate(entry.date as Date | string);
        const key = getHalfYearKey(d);
        if (halfYearsNeeded.has(key) && !anchorsByHalfYear.has(key)) {
            anchorsByHalfYear.set(key, entry);
        }
    }
    const anchors = Array.from(anchorsByHalfYear.values());
    const anchorDates = new Set(anchors.map(e => deserializeDate(e.date as Date | string).getTime()));

    const lastYearEntries: MacroHistoryEntry[] = [];
    for (const entry of history) {
        const t = deserializeDate(entry.date as Date | string).getTime();
        if (t >= oneYearAgoTime && t <= currentTime && !anchorDates.has(t)) {
            lastYearEntries.push(entry);
        }
    }
    lastYearEntries.sort(
        (a, b) =>
            deserializeDate(a.date as Date | string).getTime() - deserializeDate(b.date as Date | string).getTime()
    );

    const kept: MacroHistoryEntry[] = [...anchors, ...lastYearEntries];
    if (kept.length < maxEntries) {
        const keptTimes = new Set(kept.map(e => deserializeDate(e.date as Date | string).getTime()));
        const older = history.filter(
            e =>
                deserializeDate(e.date as Date | string).getTime() < oneYearAgoTime &&
                !keptTimes.has(deserializeDate(e.date as Date | string).getTime())
        );
        older.sort(
            (a, b) =>
                deserializeDate(b.date as Date | string).getTime() - deserializeDate(a.date as Date | string).getTime()
        );
        for (const e of older) {
            if (kept.length >= maxEntries) break;
            kept.push(e);
        }
    }
    if (kept.length > maxEntries) {
        const anchorTimes = new Set(anchors.map(e => deserializeDate(e.date as Date | string).getTime()));
        const nonAnchors = kept
            .filter(e => !anchorTimes.has(deserializeDate(e.date as Date | string).getTime()))
            .sort(
                (a, b) =>
                    deserializeDate(a.date as Date | string).getTime() -
                    deserializeDate(b.date as Date | string).getTime()
            );
        const slotsForNonAnchors = maxEntries - anchors.length;
        const keptNonAnchors = nonAnchors.slice(nonAnchors.length - slotsForNonAnchors);
        return [...anchors, ...keptNonAnchors].sort(
            (a, b) =>
                deserializeDate(a.date as Date | string).getTime() - deserializeDate(b.date as Date | string).getTime()
        );
    }
    kept.sort(
        (a, b) =>
            deserializeDate(a.date as Date | string).getTime() - deserializeDate(b.date as Date | string).getTime()
    );
    return kept;
}
