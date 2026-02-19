/**
 * Manages macro history snapshots and asset price tracking
 */

import type { GameState, MacroHistorySnapshot } from '$lib/game/types';
import { MAX_HISTORY_DAYS, MAX_MACRO_HISTORY_ENTRIES } from '$lib/game/constants/gameConstants';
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
    } else {
        // Update the last entry's date if values haven't changed (for same-day updates)
        if (state.macroHistory.length > 0) {
            state.macroHistory[state.macroHistory.length - 1].date = currentDate;
        }
    }

    // Cap by both days and entry count to avoid worker OOM in long/fast games
    const maxEntries = Math.min(MAX_HISTORY_DAYS, MAX_MACRO_HISTORY_ENTRIES);
    if (state.macroHistory.length > maxEntries) {
        state.macroHistory = state.macroHistory.slice(-maxEntries);
    }
}

/**
 * Update asset prices in the most recent history entry
 * Should be called after market prices are updated
 */
export function updateAssetPrices(state: GameState): void {
    const assetPrices = {
        stockIndex: state.macro.assetPrices.stockIndex || 0,
        bondIndex: state.macro.assetPrices.bondIndex || 0,
        gold: state.macro.assetPrices.gold || 0,
        bitcoin: state.macro.assetPrices.bitcoin || 0,
        realEstate: state.macro.assetPrices.realEstate || 0
    };

    if (state.macroHistory.length > 0) {
        // Update the last entry with current asset prices
        state.macroHistory[state.macroHistory.length - 1].indicators.assetPrices = assetPrices;
    } else {
        // If no history exists, create an entry with current asset prices
        state.macroHistory.push({
            date: new Date(state.currentDate),
            indicators: createMacroSnapshotFromGameState(state)
        });
    }
}
