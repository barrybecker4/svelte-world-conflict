/**
 * Manages macro history snapshots and asset price tracking
 */

import type { GameState, MacroHistorySnapshot } from '$lib/game/types';
import { deserializeDate } from '$lib/game/utils/serializationUtils';
import {
    MAX_HISTORY_DAYS,
    MAX_MACRO_HISTORY_ENTRIES,
    RECENT_FULL_MACRO_ENTRIES
} from '$lib/game/constants/gameConstants';
import type { MacroHistoryEntry } from '$lib/game/types';
import {
    createMacroSnapshotFromGameState,
    hasSignificantChanges,
    shouldRecordByGranularity
} from '$lib/game/utils/macroSnapshotUtils';

/**
 * Trim macro history to maxEntries while preserving one entry per year for the last 5 years.
 * Ensures the 5-year chart always has data for each year when available.
 */
function trimMacroHistoryPreservingYearlyAnchors(
    history: MacroHistoryEntry[],
    currentDate: Date,
    maxEntries: number
): MacroHistoryEntry[] {
    const currentYear = currentDate.getFullYear();
    const yearsNeeded = [currentYear - 4, currentYear - 3, currentYear - 2, currentYear - 1, currentYear];

    const anchorsByYear = new Map<number, MacroHistoryEntry>();
    for (const entry of history) {
        const y = deserializeDate(entry.date as Date | string).getFullYear();
        if (yearsNeeded.includes(y) && !anchorsByYear.has(y)) {
            anchorsByYear.set(y, entry);
        }
    }
    const anchors = Array.from(anchorsByYear.values());
    const anchorDates = new Set(anchors.map(e => deserializeDate(e.date as Date | string).getTime()));

    const kept: MacroHistoryEntry[] = [...anchors];
    for (let i = history.length - 1; i >= 0 && kept.length < maxEntries; i--) {
        const e = history[i];
        const t = deserializeDate(e.date as Date | string).getTime();
        if (!anchorDates.has(t)) {
            kept.push(e);
        }
    }
    kept.sort((a, b) => deserializeDate(a.date as Date | string).getTime() - deserializeDate(b.date as Date | string).getTime());
    return kept;
}

/**
 * Record a macro history snapshot with granularity-based sampling:
 * - Most recent year: weekly granularity (~52 entries)
 * - Years 2-5: monthly granularity (~48 entries)
 * - Always record on significant changes
 */
export function recordSnapshot(state: GameState): void {
    const previousSnapshot = state.macroHistory.length > 0 ? state.macroHistory[state.macroHistory.length - 1] : null;

    const currentSnapshot: MacroHistorySnapshot = createMacroSnapshotFromGameState(state);
    const currentDate = new Date(state.currentDate);

    const valuesChanged = !previousSnapshot || hasSignificantChanges(previousSnapshot.indicators, currentSnapshot);
    const shouldRecord = shouldRecordByGranularity(
        previousSnapshot,
        currentDate,
        valuesChanged,
        state.macroHistory.length,
        0
    );

    if (shouldRecord) {
        state.macroHistory.push({
            date: currentDate,
            indicators: currentSnapshot
        });
    }

    // Cap by entry count. Preserve one entry per year for last 5 years so 5-year chart has data.
    const maxEntries = Math.min(MAX_HISTORY_DAYS, MAX_MACRO_HISTORY_ENTRIES);
    if (state.macroHistory.length > maxEntries) {
        state.macroHistory = trimMacroHistoryPreservingYearlyAnchors(
            state.macroHistory,
            currentDate,
            maxEntries
        );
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

function isSameCalendarDay(a: Date, b: Date): boolean {
    return (
        a.getFullYear() === b.getFullYear() &&
        a.getMonth() === b.getMonth() &&
        a.getDate() === b.getDate()
    );
}

/**
 * Update macro history so the current day's snapshot reflects event-driven price changes
 * (and any other instant effects). Called after black swan events are applied so charts
 * show sharp moves (e.g. exchange hack -20% Bitcoin, major war -25% stocks) on the correct day.
 * Guarantees exactly one entry for the current calendar day with the post-event snapshot:
 * overwrites the last entry if it is same day, otherwise pushes a new entry for today.
 */
export function updateLastSnapshotAfterEvents(state: GameState): void {
    const snapshot = createMacroSnapshotFromGameState(state);
    const today = new Date(state.currentDate);

    if (state.macroHistory.length > 0) {
        const last = state.macroHistory[state.macroHistory.length - 1];
        const lastDate = deserializeDate(last.date as Date | string);
        if (isSameCalendarDay(lastDate, today)) {
            state.macroHistory[state.macroHistory.length - 1] = { ...last, indicators: snapshot };
            return;
        }
    }

    state.macroHistory.push({ date: today, indicators: snapshot });

    const maxEntries = Math.min(MAX_HISTORY_DAYS, MAX_MACRO_HISTORY_ENTRIES);
    if (state.macroHistory.length > maxEntries) {
        state.macroHistory = trimMacroHistoryPreservingYearlyAnchors(
            state.macroHistory,
            today,
            maxEntries
        );
    }

    const keepFullCount = Math.min(RECENT_FULL_MACRO_ENTRIES, state.macroHistory.length);
    if (state.macroHistory.length > keepFullCount) {
        for (let i = 0; i < state.macroHistory.length - keepFullCount; i++) {
            state.macroHistory[i].indicators.companySharePrices = {};
        }
    }
}
