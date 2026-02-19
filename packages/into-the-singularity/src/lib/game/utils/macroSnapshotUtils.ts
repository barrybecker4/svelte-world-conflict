/**
 * Shared utilities for macro snapshot creation and recording (when to record).
 * Used by server-side MacroHistoryManager. For querying/aggregating history, see macro/macroHistory.ts.
 */

import type { MacroState, MacroHistoryEntry, MacroHistorySnapshot, GameState } from '../types';
import { RECENT_YEAR_DAYS, WEEKLY_GRANULARITY_DAYS, MONTHLY_GRANULARITY_DAYS } from '../constants/gameConstants';
import { calculateAIWorkforcePercentage } from '../macro/macroIndicators';
import { daysBetween } from './dateUtils';

/**
 * Create a snapshot of current macro indicators from MacroState.
 * Callers must pass validated macro; globalGdp is required (throws if missing).
 */
export function createMacroSnapshotFromMacro(macro: MacroState): MacroHistorySnapshot {
    if (macro.globalGdp == null) {
        throw new Error('macro.globalGdp is required');
    }
    return {
        gdpGrowthRate: macro.gdpGrowthRate,
        globalGdp: macro.globalGdp,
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
            realEstate: macro.assetPrices.realEstate || 0
        },
        companySharePrices: {}
    };
}

/**
 * Create a snapshot of current macro indicators from GameState
 */
export function createMacroSnapshotFromGameState(state: GameState): MacroHistorySnapshot {
    const macroSnapshot = createMacroSnapshotFromMacro(state.macro);
    const companySharePrices: Record<string, number> = {};
    for (const [id, company] of state.companies.entries()) {
        if (company.status === 'active' && Number.isFinite(company.sharePrice)) {
            companySharePrices[id] = company.sharePrice;
        }
    }
    return { ...macroSnapshot, companySharePrices };
}

/** Asset price move beyond this fraction (e.g. 0.05 = 5%) triggers a new history snapshot. */
const ASSET_PRICE_SIGNIFICANT_MOVE = 0.05;

/**
 * Check if macro indicators have changed significantly
 */
export function hasSignificantChanges(previous: MacroHistorySnapshot, current: MacroHistorySnapshot): boolean {
    /* Same default as createMacroSnapshotFromMacro for consistency */
    const prevGdp = previous.globalGdp ?? 100_000_000_000_000;
    const currGdp = current.globalGdp ?? 100_000_000_000_000;
    const gdpChanged = prevGdp !== currGdp && Math.abs((currGdp - prevGdp) / prevGdp) > 0.0001;
    if (
        gdpChanged ||
        previous.gdpGrowthRate !== current.gdpGrowthRate ||
        previous.inflationRate !== current.inflationRate ||
        previous.unemploymentRate !== current.unemploymentRate ||
        previous.interestRate !== current.interestRate ||
        Math.abs(previous.marketSentiment - current.marketSentiment) > 0.001 ||
        Math.abs(previous.bitcoinAdoption - current.bitcoinAdoption) > 0.001 ||
        Math.abs(previous.fiatConfidence - current.fiatConfidence) > 0.5
    ) {
        return true;
    }
    const prevPrices = previous.assetPrices;
    const currPrices = current.assetPrices;
    if (prevPrices && currPrices) {
        const keys: (keyof NonNullable<MacroHistorySnapshot['assetPrices']>)[] = [
            'stockIndex',
            'bondIndex',
            'gold',
            'bitcoin',
            'realEstate'
        ];
        for (const key of keys) {
            const prev = prevPrices[key] ?? 0;
            const curr = currPrices[key] ?? 0;
            if (prev > 0 && Math.abs(curr - prev) / prev > ASSET_PRICE_SIGNIFICANT_MOVE) return true;
        }
    }
    return false;
}

/**
 * Check if we should record based on granularity rules:
 * - Most recent year (last 365 days from current date): weekly (7+ days) or significant change
 * - Years 2-5 (older than 365 days): monthly (30+ days) or significant change
 */
export function shouldRecordByGranularity(
    previous: MacroHistoryEntry | null,
    currentDate: Date,
    valuesChanged: boolean
): boolean {
    // Always record if values changed significantly
    if (valuesChanged) {
        return true;
    }

    if (!previous) {
        return true;
    }

    const daysSinceLastEntry = Math.abs(daysBetween(previous.date, currentDate));

    // Check if the previous entry is within the most recent year (365 days from current date)
    const isWithinRecentYear = daysSinceLastEntry <= RECENT_YEAR_DAYS;

    // Most recent year: weekly granularity (7+ days since last entry)
    if (isWithinRecentYear) {
        return daysSinceLastEntry >= WEEKLY_GRANULARITY_DAYS;
    }

    // Years 2-5: monthly granularity (30+ days since last entry)
    return daysSinceLastEntry >= MONTHLY_GRANULARITY_DAYS;
}
