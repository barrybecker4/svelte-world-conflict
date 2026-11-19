/**
 * Manages macro history snapshots and asset price tracking
 */

import type { GameState, MacroHistorySnapshot } from '#lib/game/types.js';
import { deserializeDate } from '#lib/game/utils/serializationUtils.js';
import {
    MAX_HISTORY_DAYS,
    MAX_MACRO_HISTORY_ENTRIES,
    RECENT_FULL_MACRO_ENTRIES,
    RECENT_MONTH_DAYS,
    RECENT_YEAR_DAYS
} from '#lib/game/constants/gameConstants.js';
import { createMacroSnapshotFromGameState, shouldRecordByGranularity } from '#lib/game/utils/macroSnapshotUtils.js';
import { trimMacroHistoryPreservingHalfYearlyAnchors } from './macroHistoryTrim';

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
 * Bootstrap macro history with an initial entry when empty (e.g. game start).
 *
 * Once history has at least one entry this is a no-op. We deliberately do not overwrite
 * the last entry's `assetPrices` with post-`updateMarketPrices` values; the last entry
 * keeps the snapshot taken at the start of the tick so trade impact and chart history
 * stay consistent across snapshot/event/black-swan passes.
 */
export function ensureMacroHistoryHasEntry(state: GameState): void {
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
