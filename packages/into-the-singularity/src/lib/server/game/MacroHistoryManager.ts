/**
 * Manages macro history snapshots and asset price tracking
 */

import type { GameState, MacroHistoryEntry, MacroHistorySnapshot } from '$lib/game/types';
import { MAX_HISTORY_DAYS } from '$lib/game/constants/gameConstants';
import { calculateAIWorkforcePercentage } from '$lib/game/macro/macroIndicators';

/**
 * Create a snapshot of current macro indicators
 */
function createMacroSnapshot(state: GameState): MacroHistorySnapshot {
    return {
        gdpGrowthRate: state.macro.gdpGrowthRate,
        inflationRate: state.macro.inflationRate,
        unemploymentRate: state.macro.unemploymentRate,
        interestRate: state.macro.interestRate,
        marketSentiment: state.macro.marketSentiment,
        bitcoinAdoption: state.macro.bitcoinAdoption,
        fiatConfidence: state.macro.fiatConfidence,
        btcDeflationRate: state.macro.btcDeflationRate,
        aiWorkforcePercentage: calculateAIWorkforcePercentage(state.macro),
        assetPrices: {
            stockIndex: state.macro.assetPrices.stockIndex || 0,
            bondIndex: state.macro.assetPrices.bondIndex || 0,
            gold: state.macro.assetPrices.gold || 0,
            bitcoin: state.macro.assetPrices.bitcoin || 0,
            realEstate: state.macro.assetPrices.realEstate || 0,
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
 * Check if it's a new day compared to previous snapshot
 */
function isNewDay(previous: MacroHistoryEntry | null, currentDate: Date): boolean {
    if (!previous) return true;
    return previous.date.toDateString() !== currentDate.toDateString();
}

/**
 * Record a macro history snapshot if values have changed or it's a new day
 */
export function recordSnapshot(state: GameState): void {
    const previousSnapshot = state.macroHistory.length > 0
        ? state.macroHistory[state.macroHistory.length - 1]
        : null;

    const currentSnapshot: MacroHistorySnapshot = createMacroSnapshot(state);
    const currentDate = new Date(state.currentDate);

    const valuesChanged = !previousSnapshot || hasSignificantChanges(previousSnapshot.indicators, currentSnapshot);
    const newDay = isNewDay(previousSnapshot, currentDate);

    if (valuesChanged || newDay) {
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

    // Limit history to last 5 years (approximately 1825 days)
    if (state.macroHistory.length > MAX_HISTORY_DAYS) {
        state.macroHistory = state.macroHistory.slice(-MAX_HISTORY_DAYS);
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
        realEstate: state.macro.assetPrices.realEstate || 0,
    };

    if (state.macroHistory.length > 0) {
        // Update the last entry with current asset prices
        state.macroHistory[state.macroHistory.length - 1].indicators.assetPrices = assetPrices;
    } else {
        // If no history exists, create an entry with current asset prices
        state.macroHistory.push({
            date: new Date(state.currentDate),
            indicators: createMacroSnapshot(state)
        });
    }
}
