// Macro history recording utilities

import type { MacroState, MacroHistoryEntry, MacroHistorySnapshot } from '../types';
import { MAX_HISTORY_DAYS } from '../constants/gameConstants';
import { calculateAIWorkforcePercentage } from '../macro/macroIndicators';

/**
 * Create a snapshot of current macro indicators
 */
function createMacroSnapshot(macro: MacroState): MacroHistorySnapshot {
    return {
        gdpGrowthRate: macro.gdpGrowthRate,
        inflationRate: macro.inflationRate,
        unemploymentRate: macro.unemploymentRate,
        interestRate: macro.interestRate,
        marketSentiment: macro.marketSentiment,
        bitcoinAdoption: macro.bitcoinAdoption,
        fiatConfidence: macro.fiatConfidence,
        btcDeflationRate: macro.btcDeflationRate,
        aiWorkforcePercentage: calculateAIWorkforcePercentage(macro),
        assetPrices: {
            stockIndex: macro.assetPrices.stockIndex || 0,
            bondIndex: macro.assetPrices.bondIndex || 0,
            gold: macro.assetPrices.gold || 0,
            bitcoin: macro.assetPrices.bitcoin || 0,
            realEstate: macro.assetPrices.realEstate || 0,
        },
    };
}

/**
 * Check if macro indicators have changed significantly
 */
function hasSignificantChanges(
    previous: MacroHistorySnapshot,
    current: MacroHistorySnapshot
): boolean {
    return (
        previous.gdpGrowthRate !== current.gdpGrowthRate ||
        previous.inflationRate !== current.inflationRate ||
        previous.unemploymentRate !== current.unemploymentRate ||
        previous.interestRate !== current.interestRate ||
        Math.abs(previous.marketSentiment - current.marketSentiment) > 0.001 ||
        Math.abs(previous.bitcoinAdoption - current.bitcoinAdoption) > 0.001 ||
        Math.abs(previous.fiatConfidence - current.fiatConfidence) > 0.5
    );
}

/**
 * Check if it's a new day
 */
function isNewDay(previousDate: Date | null, currentDate: Date): boolean {
    return !previousDate || previousDate.toDateString() !== currentDate.toDateString();
}

/**
 * Record macro history entry if needed
 */
export function recordMacroHistory(
    macro: MacroState,
    macroHistory: MacroHistoryEntry[],
    currentDate: Date
): void {
    const previousSnapshot = macroHistory.length > 0 ? macroHistory[macroHistory.length - 1] : null;
    const currentSnapshot = createMacroSnapshot(macro);

    const newDay = isNewDay(previousSnapshot?.date || null, currentDate);
    const valuesChanged = !previousSnapshot || hasSignificantChanges(previousSnapshot.indicators, currentSnapshot);

    if (valuesChanged || newDay) {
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
            indicators: createMacroSnapshot(macro),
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
