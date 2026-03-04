// Macro economic simulation and updates

import type { MacroState, GameState } from '../types';
import type { GlobalAIPopulation } from '../types/macro';
import {
    shouldUpdateQuarterly,
    shouldUpdateMonthly,
    shouldUpdateFedMeeting,
    shouldUpdateAnnually
} from '../utils/dateUtils';
import {
    updateGDPGrowth,
    updateInflation,
    updateInterestRates,
    updateUnemployment,
    updateDebtToGdp,
    updateEnergyThroughput,
    updateMedianHomePriceBtc,
    updateMarketSentiment,
    updateFearIndexMeanReversion,
    updatePoliticalStabilityMeanReversion,
    updateBitcoinAdoption,
    updateFiatConfidence,
    checkMonetaryStandardTransition,
    updateEffectiveInterestRate,
    updateExpectations,
    decayBtcCirculatingSupply
} from './macroIndicators';

const INTEREST_RATE_HISTORY_MAX_DAYS = 540;

function aggregateCompanyBtcHoldings(gameState: GameState): number {
    let total = 0;
    const companies = gameState.companies.values();
    for (const company of companies) {
        const portfolio = company.portfolio;
        total += portfolio?.bitcoin ?? 0;
    }
    return total;
}

function ensureLastUpdateDates(macro: MacroState, currentDate: Date): void {
    if (!macro.lastGdpUpdate) macro.lastGdpUpdate = new Date(currentDate);
    if (!macro.lastInflationUpdate) macro.lastInflationUpdate = new Date(currentDate);
    if (!macro.lastUnemploymentUpdate) macro.lastUnemploymentUpdate = new Date(currentDate);
    if (!macro.lastInterestRateUpdate) macro.lastInterestRateUpdate = new Date(currentDate);
    if (!macro.lastBitcoinAdoptionUpdate) macro.lastBitcoinAdoptionUpdate = new Date(currentDate);
    if (!macro.lastBtcSupplyDecay) macro.lastBtcSupplyDecay = new Date(currentDate);
}

function runQuarterlyUpdatesSharedWithGdp(macro: MacroState, gameState: GameState): void {
    const lastUpdate = macro.lastGdpUpdate;
    const currentDate = gameState.currentDate;
    if (!lastUpdate || !shouldUpdateQuarterly(lastUpdate, currentDate)) return;
    updateDebtToGdp(macro);
    updateGDPGrowth(macro);
    updateEnergyThroughput(macro);
    updateMedianHomePriceBtc(macro);
    macro.lastGdpUpdate = new Date(currentDate);
}

function updateInflationIfMonthly(macro: MacroState, gameState: GameState): void {
    const lastUpdate = macro.lastInflationUpdate;
    const currentDate = gameState.currentDate;
    if (!lastUpdate || !shouldUpdateMonthly(lastUpdate, currentDate)) return;
    updateInflation(macro);
    macro.lastInflationUpdate = new Date(currentDate);
}

function updateUnemploymentIfQuarterly(macro: MacroState, gameState: GameState): void {
    const lastUpdate = macro.lastUnemploymentUpdate;
    const currentDate = gameState.currentDate;
    if (!lastUpdate || !shouldUpdateQuarterly(lastUpdate, currentDate)) return;
    updateUnemployment(macro, gameState);
    macro.lastUnemploymentUpdate = new Date(currentDate);
}

function trimInterestRateHistory(macro: MacroState): void {
    const history = macro.interestRateHistory;
    if (history.length <= INTEREST_RATE_HISTORY_MAX_DAYS) return;
    const trimmed = history.slice(-INTEREST_RATE_HISTORY_MAX_DAYS);
    macro.interestRateHistory = trimmed;
}

function updateInterestRatesIfFedMeeting(macro: MacroState, gameState: GameState): void {
    const lastUpdate = macro.lastInterestRateUpdate;
    const currentDate = gameState.currentDate;
    if (!lastUpdate || !shouldUpdateFedMeeting(lastUpdate, currentDate)) return;
    updateInterestRates(macro);
    macro.lastInterestRateUpdate = new Date(currentDate);
    macro.interestRateHistory.push(macro.interestRate);
    trimInterestRateHistory(macro);
}

function updateBtcSupplyDecayIfAnnually(macro: MacroState, gameState: GameState): void {
    const lastUpdate = macro.lastBtcSupplyDecay;
    const currentDate = gameState.currentDate;
    if (!lastUpdate || !shouldUpdateAnnually(lastUpdate, currentDate)) return;
    decayBtcCirculatingSupply(macro);
    macro.lastBtcSupplyDecay = new Date(currentDate);
}

function applyCumulativeInflationDaily(macro: MacroState): void {
    const standard = macro.monetaryStandard;
    if (standard === 'fiat' || standard === 'transitional') {
        const dailyFactor = 1 + macro.inflationRate / 365;
        macro.cumulativeInflation = (1 + macro.cumulativeInflation) * dailyFactor - 1;
        return;
    }
    if (standard === 'bitcoin') {
        macro.yearsOnBtcStandard += 1 / 365;
        const dailyDeflationFactor = 1 - (macro.btcDeflationRate ?? 0) / 365;
        macro.cumulativeInflation = (1 + macro.cumulativeInflation) * dailyDeflationFactor - 1;
    }
}

export function updateMacroEconomy(macro: MacroState, gameState: GameState): void {
    const currentDate = gameState.currentDate;
    macro.companyBtcHoldings = aggregateCompanyBtcHoldings(gameState);
    ensureLastUpdateDates(macro, currentDate);

    runQuarterlyUpdatesSharedWithGdp(macro, gameState);
    updateInflationIfMonthly(macro, gameState);
    updateUnemploymentIfQuarterly(macro, gameState);
    updateInterestRatesIfFedMeeting(macro, gameState);

    updateEffectiveInterestRate(macro);
    updateExpectations(macro);
    updateMarketSentiment(macro);
    updateFearIndexMeanReversion(macro);
    updatePoliticalStabilityMeanReversion(macro);
    updateBitcoinAdoption(macro, gameState);
    updateBtcSupplyDecayIfAnnually(macro, gameState);
    updateFiatConfidence(macro, gameState);
    checkMonetaryStandardTransition(macro, gameState);
    applyCumulativeInflationDaily(macro);
}

function ensureGlobalAIPopulationInitialized(macro: MacroState): void {
    const current = macro.globalAIPopulation;
    if (current && typeof current === 'object') return;
    macro.globalAIPopulation = {
        total: 0,
        byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 }
    };
}

function computeAIPopulationTotal(yearsSince2024: number): number {
    const growthFactor = Math.pow(10, yearsSince2024 / 5);
    return Math.floor(1_000_000 * growthFactor);
}

function computeByTier(yearsSince2024: number, growthFactor: number): GlobalAIPopulation['byTier'] {
    const workerOffset = Math.max(0, yearsSince2024 - 3);
    const managerOffset = Math.max(0, yearsSince2024 - 11);
    const executiveOffset = Math.max(0, yearsSince2024 - 13);
    return {
        assistant: Math.floor(800_000 * growthFactor),
        worker: Math.floor((150_000 * growthFactor * workerOffset) / 10),
        manager: Math.floor((40_000 * growthFactor * managerOffset) / 10),
        executive: Math.floor((10_000 * growthFactor * executiveOffset) / 10)
    };
}

function applyProductivityGain(macro: MacroState): void {
    const hasAgi = macro.achievedMilestones.includes('agi');
    const productivityCap = hasAgi ? 2.0 : 1.0;
    const aiPop = macro.globalAIPopulation as GlobalAIPopulation;
    const total = aiPop.total;
    const laborForce = macro.laborForce;
    const aiPerHuman = total / laborForce;
    macro.aiProductivityGain = Math.min(productivityCap, aiPerHuman * 0.1);
}

export function updateGlobalAIPopulation(macro: MacroState, gameYear: number): void {
    const yearsSince2024 = gameYear - 2024;
    ensureGlobalAIPopulationInitialized(macro);
    const growthFactor = Math.pow(10, yearsSince2024 / 5);
    const total = computeAIPopulationTotal(yearsSince2024);
    const byTier = computeByTier(yearsSince2024, growthFactor);
    const aiPop = macro.globalAIPopulation as GlobalAIPopulation;
    aiPop.total = total;
    aiPop.byTier = byTier;
    applyProductivityGain(macro);
}
