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
import {
    createMacroSnapshotFromGameState,
    hasSignificantChanges,
    shouldRecordByGranularity
} from '$lib/game/utils/macroSnapshotUtils';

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
    const shouldRecord = shouldRecordByGranularity(previousSnapshot, currentDate, valuesChanged);

    if (shouldRecord) {
        state.macroHistory.push({
            date: currentDate,
            indicators: currentSnapshot
        });
    }

    // Cap by both days and entry count to avoid worker OOM in long/fast games
    const maxEntries = Math.min(MAX_HISTORY_DAYS, MAX_MACRO_HISTORY_ENTRIES);
    if (state.macroHistory.length > maxEntries) {
        state.macroHistory = state.macroHistory.slice(-maxEntries);
    }

    // Strip companySharePrices from older entries; keep last N for share price charts
    const keepFullCount = Math.min(RECENT_FULL_MACRO_ENTRIES, state.macroHistory.length);
    if (state.macroHistory.length > keepFullCount) {
        for (let i = 0; i < state.macroHistory.length - keepFullCount; i++) {
            state.macroHistory[i].indicators.companySharePrices = {};
        }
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
 * Update asset prices in the most recent history entry.
 * Only updates when the last entry was recorded today (we just added it this tick).
 * Avoids overwriting historical entries when we skip recording due to granularity.
 */
export function updateAssetPrices(state: GameState): void {
    const assetPrices = {
        stockIndex: state.macro.assetPrices.stockIndex || 0,
        bondIndex: state.macro.assetPrices.bondIndex || 0,
        gold: state.macro.assetPrices.gold || 0,
        bitcoin: state.macro.assetPrices.bitcoin || 0,
        realEstate: state.macro.assetPrices.realEstate || 0
    };

    const currentDate = new Date(state.currentDate);
    const lastEntry = state.macroHistory.length > 0 ? state.macroHistory[state.macroHistory.length - 1] : null;

    if (lastEntry && isSameCalendarDay(deserializeDate(lastEntry.date as Date | string), currentDate)) {
        lastEntry.indicators.assetPrices = assetPrices;
    } else if (state.macroHistory.length === 0) {
        // If no history exists, create an entry with current asset prices
        state.macroHistory.push({
            date: new Date(state.currentDate),
            indicators: createMacroSnapshotFromGameState(state)
        });
    }
}
