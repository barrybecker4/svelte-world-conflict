/**
 * Shared utilities for macro snapshot creation and recording (when to record).
 * Used by server-side MacroHistoryManager. For querying/aggregating history, see macro/macroHistory.ts.
 */

import type { MacroState, MacroHistoryEntry, MacroHistorySnapshot, GameState } from '../types';
import { RECENT_MONTH_GRANULARITY_DAYS } from '../constants/gameConstants';
import { calculateAIWorkforcePercentage, getEffectiveLifeExpectancy } from '../macro/macroIndicators';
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
        aiProductivityGain: macro.aiProductivityGain,
        globalPopulation: macro.globalPopulation,
        biologicalHumanPopulation: macro.biologicalHumanPopulation,
        digitalHumanPopulation: macro.digitalHumanPopulation,
        globalAIPopulationTotal: macro.globalAIPopulation.total,
        effectiveLifeExpectancy: getEffectiveLifeExpectancy(macro),
        politicalStabilityRaw: macro.politicalStability,
        fearIndex: macro.fearIndex,
        monetaryStandard: macro.monetaryStandard,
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

const ASSET_PRICE_SIGNIFICANT_MOVE = 0.05;
const DEFAULT_GDP = 100_000_000_000_000;

function hasSignificantMacroChange(previous: MacroHistorySnapshot, current: MacroHistorySnapshot): boolean {
    const prevGdp = previous.globalGdp ?? DEFAULT_GDP;
    const currGdp = current.globalGdp ?? DEFAULT_GDP;
    const gdpChanged = prevGdp !== currGdp && Math.abs((currGdp - prevGdp) / prevGdp) > 0.0001;
    if (gdpChanged) return true;
    if (previous.gdpGrowthRate !== current.gdpGrowthRate) return true;
    if (previous.inflationRate !== current.inflationRate) return true;
    if (previous.unemploymentRate !== current.unemploymentRate) return true;
    if (previous.interestRate !== current.interestRate) return true;
    if ((previous.debtToGdp ?? 0) !== (current.debtToGdp ?? 0)) return true;
    if (Math.abs(previous.marketSentiment - current.marketSentiment) > 0.001) return true;
    if (Math.abs(previous.bitcoinAdoption - current.bitcoinAdoption) > 0.001) return true;
    if (Math.abs(previous.fiatConfidence - current.fiatConfidence) > 0.5) return true;
    return false;
}

const ASSET_KEYS: (keyof NonNullable<MacroHistorySnapshot['assetPrices']>)[] = [
    'stockIndex',
    'bondIndex',
    'gold',
    'bitcoin',
    'realEstate'
];

function hasSignificantAssetPriceChange(previous: MacroHistorySnapshot, current: MacroHistorySnapshot): boolean {
    const prevPrices = previous.assetPrices;
    const currPrices = current.assetPrices;
    if (!prevPrices || !currPrices) return false;
    for (const key of ASSET_KEYS) {
        const prev = prevPrices[key] ?? 0;
        const curr = currPrices[key] ?? 0;
        if (prev > 0 && Math.abs(curr - prev) / prev > ASSET_PRICE_SIGNIFICANT_MOVE) return true;
    }
    return false;
}

export function hasSignificantChanges(previous: MacroHistorySnapshot, current: MacroHistorySnapshot): boolean {
    if (hasSignificantMacroChange(previous, current)) return true;
    if (hasSignificantAssetPriceChange(previous, current)) return true;
    return false;
}

const TARGET_ENTRIES_LAST_MONTH = 10;

function getPreviousDate(previous: MacroHistoryEntry): Date {
    return deserializeDate(previous.date as Date | string);
}

function isYearBoundary(previous: MacroHistoryEntry, currentDate: Date): boolean {
    const prevYear = getPreviousDate(previous).getFullYear();
    return currentDate.getFullYear() !== prevYear;
}

function halfYearKey(year: number, month: number): number {
    return year * 2 + Math.floor(month / 6);
}

function isHalfYearBoundary(previous: MacroHistoryEntry, currentDate: Date): boolean {
    const prevDate = getPreviousDate(previous);
    const currentKey = halfYearKey(currentDate.getFullYear(), currentDate.getMonth());
    const prevKey = halfYearKey(prevDate.getFullYear(), prevDate.getMonth());
    return currentKey !== prevKey;
}

function shouldBackfillLastMonth(previous: MacroHistoryEntry, currentDate: Date, entriesInLast30Days: number): boolean {
    const prevDate = getPreviousDate(previous);
    const gap = Math.abs(daysBetween(prevDate, currentDate));
    if (entriesInLast30Days >= TARGET_ENTRIES_LAST_MONTH) return false;
    return gap >= RECENT_MONTH_GRANULARITY_DAYS;
}

export function shouldRecordByGranularity(
    previous: MacroHistoryEntry | null,
    currentDate: Date,
    historyLength: number,
    entriesInLast30Days: number,
    entriesInLast365Days: number
): boolean {
    if (!previous) return true;
    if (isYearBoundary(previous, currentDate)) return true;
    if (isHalfYearBoundary(previous, currentDate)) return true;
    if (shouldBackfillLastMonth(previous, currentDate, entriesInLast30Days)) return true;
    return false;
}
