/**
 * Manages macro history snapshots and asset price tracking
 */

import type { GameState, MacroHistorySnapshot } from '$lib/game/types';
import { deserializeDate } from '$lib/game/utils/serializationUtils';
import {
    MAX_HISTORY_DAYS,
    MAX_MACRO_HISTORY_ENTRIES,
    RECENT_FULL_MACRO_ENTRIES,
    RECENT_MONTH_DAYS,
    RECENT_YEAR_DAYS
} from '$lib/game/constants/gameConstants';
import type { MacroHistoryEntry } from '$lib/game/types';
import { createMacroSnapshotFromGameState, shouldRecordByGranularity } from '$lib/game/utils/macroSnapshotUtils';

/** Half-year key: year * 2 + 0 (Jan–Jun) or 1 (Jul–Dec). */
function getHalfYearKey(date: Date): number {
    return date.getFullYear() * 2 + Math.floor(date.getMonth() / 6);
}

/**
 * Trim macro history to maxEntries while preserving:
 * - One entry per half-year for the last 5 years (5-year chart).
 * - All entries in the last 365 days (Last Year chart 4-week buckets).
 * Remaining slots filled with newest entries older than 1 year.
 */
function trimMacroHistoryPreservingHalfYearlyAnchors(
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

/**
 * Record a macro history snapshot with granularity-based sampling:
 * - Most recent year: weekly granularity (~52 entries)
 * - Years 2-5: monthly granularity (~48 entries)
 * - Always record on significant changes
 */
function countEntriesInLastDays(history: { date: Date | string }[], currentDate: Date, days: number): number {
    const cutoff = new Date(currentDate);
    cutoff.setDate(cutoff.getDate() - days);
    const cutoffTime = cutoff.getTime();
    const currentTime = currentDate.getTime();
    return history.filter(entry => {
        const t = deserializeDate(entry.date as Date | string).getTime();
        return t >= cutoffTime && t <= currentTime && Number.isFinite(t);
    }).length;
}

export function recordSnapshot(state: GameState): void {
    const previousSnapshot = state.macroHistory.length > 0 ? state.macroHistory[state.macroHistory.length - 1] : null;

    const currentSnapshot: MacroHistorySnapshot = createMacroSnapshotFromGameState(state);
    const currentDate = new Date(state.currentDate);

    const entriesInLast30Days = countEntriesInLastDays(state.macroHistory, currentDate, RECENT_MONTH_DAYS);
    const entriesInLast365Days = countEntriesInLastDays(state.macroHistory, currentDate, RECENT_YEAR_DAYS);

    const shouldRecord = shouldRecordByGranularity(
        previousSnapshot,
        currentDate,
        state.macroHistory.length,
        entriesInLast30Days,
        entriesInLast365Days
    );

    if (shouldRecord) {
        state.macroHistory.push({
            date: currentDate,
            indicators: currentSnapshot
        });
    }

    // Cap by entry count. Preserve one entry per half-year for last 5 years so 5-year chart has data.
    const maxEntries = Math.min(MAX_HISTORY_DAYS, MAX_MACRO_HISTORY_ENTRIES);
    if (state.macroHistory.length > maxEntries) {
        state.macroHistory = trimMacroHistoryPreservingHalfYearlyAnchors(state.macroHistory, currentDate, maxEntries);
    }

    // Strip companySharePrices from older entries; keep last N for share price charts
    const keepFullCount = Math.min(RECENT_FULL_MACRO_ENTRIES, state.macroHistory.length);
    if (state.macroHistory.length > keepFullCount) {
        for (let i = 0; i < state.macroHistory.length - keepFullCount; i++) {
            state.macroHistory[i].indicators.companySharePrices = {};
        }
    }
}

/**
 * Ensure macro history has an entry when empty (e.g. game start).
 * We do not overwrite the last entry's assetPrices with post-updateMarketPrices values;
 * the last entry keeps the snapshot-from-start-of-tick so trade impact and chart history stay consistent.
 */
export function updateAssetPrices(state: GameState): void {
    if (state.macroHistory.length === 0) {
        state.macroHistory.push({
            date: new Date(state.currentDate),
            indicators: createMacroSnapshotFromGameState(state)
        });
    }
}

function isSameCalendarDay(a: Date, b: Date | string): boolean {
    const d = deserializeDate(b);
    return a.getFullYear() === d.getFullYear() && a.getMonth() === d.getMonth() && a.getDate() === d.getDate();
}

/**
 * Update the most recent macro history entry's indicators to reflect event-driven price changes
 * (e.g. exchange hack -20% Bitcoin, major war -25% stocks). Called after black swan events.
 * When history has exactly one entry, that entry is the initial bootstrap; do not overwrite.
 * When the last entry is not the same calendar day as state.currentDate, push a new entry for
 * today so the event is visible at the correct date on charts; otherwise overwrite the last entry.
 */
export function updateLastSnapshotAfterEvents(state: GameState): void {
    if (state.macroHistory.length === 0) return;
    if (state.macroHistory.length === 1) return;
    const snapshot = createMacroSnapshotFromGameState(state);
    const last = state.macroHistory[state.macroHistory.length - 1];
    const currentDate = new Date(state.currentDate);
    if (!isSameCalendarDay(currentDate, last.date)) {
        state.macroHistory.push({ date: currentDate, indicators: snapshot });
        return;
    }
    state.macroHistory[state.macroHistory.length - 1] = { ...last, indicators: snapshot };
}
