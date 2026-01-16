// Macro history recording utilities

import type { MacroState, MacroHistoryEntry } from '../types';
import { MAX_HISTORY_DAYS } from '../constants/gameConstants';
import {
    createMacroSnapshotFromMacro,
    hasSignificantChanges,
    shouldRecordByGranularity
} from '../utils/macroHistoryUtils';

/**
 * Record macro history entry with granularity-based sampling:
 * - Most recent year: weekly granularity (~52 entries)
 * - Years 2-5: monthly granularity (~48 entries)
 * - Always record on significant changes
 */
export function recordMacroHistory(
    macro: MacroState,
    macroHistory: MacroHistoryEntry[],
    currentDate: Date
): void {
    const previousSnapshot = macroHistory.length > 0 ? macroHistory[macroHistory.length - 1] : null;
    const currentSnapshot = createMacroSnapshotFromMacro(macro);

    const valuesChanged = !previousSnapshot || hasSignificantChanges(previousSnapshot.indicators, currentSnapshot);
    const shouldRecord = shouldRecordByGranularity(previousSnapshot, currentDate, valuesChanged);

    if (shouldRecord) {
        macroHistory.push({
            date: new Date(currentDate),
            indicators: currentSnapshot,
        });
    } else {
        // Update the last entry's date if values haven't changed
        if (macroHistory.length > 0) {
            macroHistory[macroHistory.length - 1].date = new Date(currentDate);
        }
    }

    // Limit history to last 5 years
    // With granularity sampling, this should result in ~100 entries instead of 1825
    if (macroHistory.length > MAX_HISTORY_DAYS) {
        macroHistory.splice(0, macroHistory.length - MAX_HISTORY_DAYS);
    }
}

/**
 * Update asset prices in the latest macro history entry
 */
export function updateAssetPricesInHistory(
    macro: MacroState,
    macroHistory: MacroHistoryEntry[]
): void {
    if (macroHistory.length === 0) {
        // Create entry if none exists
        macroHistory.push({
            date: new Date(),
            indicators: createMacroSnapshotFromMacro(macro),
        });
        return;
    }

    const lastEntry = macroHistory[macroHistory.length - 1];
    lastEntry.indicators.assetPrices = {
        stockIndex: macro.assetPrices.stockIndex || 0,
        bondIndex: macro.assetPrices.bondIndex || 0,
        gold: macro.assetPrices.gold || 0,
        bitcoin: macro.assetPrices.bitcoin || 0,
        realEstate: macro.assetPrices.realEstate || 0,
    };
}
