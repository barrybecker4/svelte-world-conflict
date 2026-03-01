/**
 * Shared utilities for macro snapshot creation and recording (when to record).
 * Used by server-side MacroHistoryManager. For querying/aggregating history, see macro/macroHistory.ts.
 */

import type { MacroState, MacroHistoryEntry, MacroHistorySnapshot, GameState } from '../types';
import {
    RECENT_MONTH_DAYS,
    RECENT_MONTH_GRANULARITY_DAYS,
    RECENT_YEAR_DAYS,
    MONTHLY_GRANULARITY_DAYS,
    YEARLY_GRANULARITY_DAYS,
    DAILY_GRANULARITY_UNTIL_ENTRIES
} from '../constants/gameConstants';
import { calculateAIWorkforcePercentage } from '../macro/macroIndicators';
import { daysBetween } from './dateUtils';
import { deserializeDate } from './serializationUtils';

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
        globalGdpBtc: macro.globalGdpBtc,
        energyThroughputTwPerDay: macro.energyThroughputTwPerDay,
        medianHomePriceBtc: macro.medianHomePriceBtc,
        inflationRate: macro.inflationRate,
        unemploymentRate: macro.unemploymentRate,
        interestRate: macro.interestRate,
        debtToGdp: macro.debtToGdp,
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
        (previous.debtToGdp ?? 0) !== (current.debtToGdp ?? 0) ||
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
 * Record at fixed intervals. Trimming (MAX_MACRO_HISTORY_ENTRIES) caps total array size.
 *
 * - First 10 entries: daily (bootstrap new-game "Last Month" chart)
 * - Last 30 days: every 3 days (~10 points for Last Month chart)
 * - Days 31-365: every 30 days (~12 points for Last Year chart)
 * - 365+ days: every 365 days (5 points for Last 5 Years chart)
 */
export function shouldRecordByGranularity(
    previous: MacroHistoryEntry | null,
    currentDate: Date,
    valuesChanged: boolean,
    historyLength: number,
    _entriesInLast30Days: number
): boolean {
    if (!previous) {
        return true;
    }

    // Always record when asset prices or key indicators changed significantly (e.g. black swan
    // events); updateLastSnapshotAfterEvents will overwrite with post-event snapshot.
    if (valuesChanged) return true;

    // Always record when we cross a year boundary (ensures 5-year chart gets one point per year)
    const prevYear = deserializeDate(previous.date as Date | string).getFullYear();
    if (currentDate.getFullYear() !== prevYear) {
        return true;
    }

    const gap = Math.abs(daysBetween(previous.date, currentDate));

    // First 10 entries: daily so "Last Month" chart fills quickly in new games
    if (historyLength < DAILY_GRANULARITY_UNTIL_ENTRIES) {
        return gap >= 1;
    }

    // Last 30 days: every 3 days (trimming caps total entries, no per-window cap needed)
    if (gap <= RECENT_MONTH_DAYS) {
        return gap >= RECENT_MONTH_GRANULARITY_DAYS;
    }

    // Last year (31-365 days): every 30 days
    if (gap <= RECENT_YEAR_DAYS) {
        return gap >= MONTHLY_GRANULARITY_DAYS;
    }

    // Years 2-5: every 365 days
    return gap >= YEARLY_GRANULARITY_DAYS;
}
