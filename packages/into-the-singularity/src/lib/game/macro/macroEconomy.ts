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

function aggregateCompanyBtcHoldings(gameState: GameState): number {
    let total = 0;
    for (const company of gameState.companies.values()) {
        total += company.portfolio?.bitcoin ?? 0;
    }
    return total;
}

/**
 * Update macro economic indicators
 * Called daily in simulation
 * Updates indicators at appropriate intervals (quarterly, monthly, etc.)
 */
export function updateMacroEconomy(macro: MacroState, gameState: GameState): void {
    const currentDate = gameState.currentDate;

    macro.companyBtcHoldings = aggregateCompanyBtcHoldings(gameState);

    // Initialize last update dates if not set
    if (!macro.lastGdpUpdate) macro.lastGdpUpdate = new Date(currentDate);
    if (!macro.lastInflationUpdate) macro.lastInflationUpdate = new Date(currentDate);
    if (!macro.lastUnemploymentUpdate) macro.lastUnemploymentUpdate = new Date(currentDate);
    if (!macro.lastInterestRateUpdate) macro.lastInterestRateUpdate = new Date(currentDate);
    if (!macro.lastBitcoinAdoptionUpdate) macro.lastBitcoinAdoptionUpdate = new Date(currentDate);
    if (!macro.lastBtcSupplyDecay) macro.lastBtcSupplyDecay = new Date(currentDate);

    // Update GDP growth every 3 months (quarterly)
    if (shouldUpdateQuarterly(macro.lastGdpUpdate, currentDate)) {
        updateGDPGrowth(macro);
        macro.lastGdpUpdate = new Date(currentDate);
    }

    // Update inflation monthly with small random changes
    if (shouldUpdateMonthly(macro.lastInflationUpdate, currentDate)) {
        updateInflation(macro);
        macro.lastInflationUpdate = new Date(currentDate);
    }

    // Update unemployment every 3 months (quarterly)
    if (shouldUpdateQuarterly(macro.lastUnemploymentUpdate, currentDate)) {
        updateUnemployment(macro, gameState);
        macro.lastUnemploymentUpdate = new Date(currentDate);
    }

    // Update interest rates every 6 weeks (Fed meetings)
    if (shouldUpdateFedMeeting(macro.lastInterestRateUpdate, currentDate)) {
        updateInterestRates(macro);
        macro.lastInterestRateUpdate = new Date(currentDate);
        macro.interestRateHistory.push(macro.interestRate);
        const maxHistoryDays = 540;
        if (macro.interestRateHistory.length > maxHistoryDays) {
            macro.interestRateHistory = macro.interestRateHistory.slice(-maxHistoryDays);
        }
    }

    // Update effective interest rate (lagged effect) daily
    updateEffectiveInterestRate(macro);

    // Update expectations daily (forward-looking indicators)
    updateExpectations(macro);

    // Update market sentiment daily with small random changes (0-3%)
    updateMarketSentiment(macro);

    // Mean-revert fear index and political stability toward baseline over time
    updateFearIndexMeanReversion(macro);
    updatePoliticalStabilityMeanReversion(macro);

    // Update Bitcoin adoption slowly (monotonically increasing, but can accelerate with events)
    updateBitcoinAdoption(macro, gameState);

    // Decay BTC circulating supply annually (lost coins)
    if (shouldUpdateAnnually(macro.lastBtcSupplyDecay, currentDate)) {
        decayBtcCirculatingSupply(macro);
        macro.lastBtcSupplyDecay = new Date(currentDate);
    }

    // Update fiat confidence (inversely correlated with bitcoin adoption, but loose with fluctuations)
    updateFiatConfidence(macro, gameState);

    // Check for monetary standard transitions
    checkMonetaryStandardTransition(macro, gameState);

    // Update cumulative inflation (transitional still denominated in fiat, so it accumulates)
    if (macro.monetaryStandard === 'fiat' || macro.monetaryStandard === 'transitional') {
        macro.cumulativeInflation += macro.inflationRate / 365;
    } else if (macro.monetaryStandard === 'bitcoin') {
        macro.yearsOnBtcStandard += 1 / 365;
        // Deflation increases purchasing power
        macro.cumulativeInflation -= macro.btcDeflationRate / 365;
    }
}

/**
 * Update global AI population (simplified for Phase 2)
 */
export function updateGlobalAIPopulation(macro: MacroState, gameYear: number): void {
    const yearsSince2024 = gameYear - 2024;
    const growthFactor = Math.pow(10, yearsSince2024 / 5); // 10x every 5 years

    if (!macro.globalAIPopulation || typeof macro.globalAIPopulation !== 'object') {
        macro.globalAIPopulation = {
            total: 0,
            byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 }
        };
    }

    const aiPop = macro.globalAIPopulation as GlobalAIPopulation;
    aiPop.total = Math.floor(1_000_000 * growthFactor);
    aiPop.byTier = {
        assistant: Math.floor(800_000 * growthFactor),
        worker: Math.floor((150_000 * growthFactor * Math.max(0, yearsSince2024 - 3)) / 10),
        manager: Math.floor((40_000 * growthFactor * Math.max(0, yearsSince2024 - 11)) / 10),
        executive: Math.floor((10_000 * growthFactor * Math.max(0, yearsSince2024 - 13)) / 10)
    };

    // Update AI productivity gain. Post-AGI, allow up to 200% (singularity-era productivity)
    const productivityCap = macro.achievedMilestones.includes('agi') ? 2.0 : 1.0;
    const aiPerHuman = aiPop.total / macro.laborForce;
    macro.aiProductivityGain = Math.min(productivityCap, aiPerHuman * 0.1);
}
