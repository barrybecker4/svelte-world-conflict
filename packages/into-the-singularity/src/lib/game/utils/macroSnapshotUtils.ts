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
    YEARLY_GRANULARITY_DAYS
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
    const btcPrice = macro.assetPrices?.bitcoin;
    if (btcPrice == null || btcPrice <= 0 || !Number.isFinite(btcPrice)) {
        throw new Error(
            `Cannot record macro snapshot: assetPrices.bitcoin must be a positive number (got ${btcPrice}). ` +
                'Indicates a logic bug; fix the code path that left Bitcoin price invalid.'
        );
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
            bitcoin: btcPrice,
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

/** Target points for Last Month chart (backfill when below this). */
const TARGET_ENTRIES_LAST_MONTH = 10;
/** Target 4-week buckets for Last Year chart (backfill when below this). */
const TARGET_ENTRIES_LAST_YEAR = 13;

/**
 * Record at fixed 3-day intervals when the last-30-day window has fewer than
 * TARGET_ENTRIES_LAST_MONTH entries. This naturally bootstraps a new game (ramp
 * from 1 to 10 points over the first ~27 days) and maintains steady state thereafter
 * without any transition-period dips.
 *
 * With RECENT_MONTH_GRANULARITY_DAYS=3 and MAX_MACRO_HISTORY_ENTRIES=150, this also
 * yields ~122 entries/year — enough for 13 four-week buckets in the Last Year chart.
 *
 * Year-boundary entries are always recorded to anchor the Last 5 Years chart.
 */
export function shouldRecordByGranularity(
    previous: MacroHistoryEntry | null,
    currentDate: Date,
    historyLength: number,
    entriesInLast30Days: number,
    entriesInLast365Days: number
): boolean {
    if (!previous) {
        return true;
    }

    // Always record when we cross a year boundary (ensures 5-year chart gets one point per year)
    const prevYear = deserializeDate(previous.date as Date | string).getFullYear();
    if (currentDate.getFullYear() !== prevYear) {
        return true;
    }

    // Record when we cross a half-year boundary so the 5-year chart has one point per 6 months.
    const prevDate = deserializeDate(previous.date as Date | string);
    const halfYearKey = (y: number, m: number) => y * 2 + Math.floor(m / 6);
    if (halfYearKey(currentDate.getFullYear(), currentDate.getMonth()) !== halfYearKey(prevDate.getFullYear(), prevDate.getMonth())) {
        return true;
    }

    const gap = Math.abs(daysBetween(prevDate, currentDate));

    // Record at 3-day intervals to maintain ~10 entries in the last 30 days.
    // This also bootstraps a new game smoothly (0→10 points over first 27 days)
    // without the transition-period dip caused by daily bootstrap entries aging out faster
    // than 3-day replacements can refill them.
    if (entriesInLast30Days < TARGET_ENTRIES_LAST_MONTH && gap >= RECENT_MONTH_GRANULARITY_DAYS) {
        return true;
    }

    return false;
}
