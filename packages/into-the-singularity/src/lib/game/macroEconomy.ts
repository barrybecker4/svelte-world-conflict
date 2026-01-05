// Macro economic simulation and updates

import type { MacroState, GameState } from './types';
import { updateCreditLine } from './loans';

/**
 * Update macro economic indicators
 * Called daily in simulation
 * Updates indicators at appropriate intervals (quarterly, monthly, etc.)
 */
export function updateMacroEconomy(macro: MacroState, gameState: GameState): void {
    const currentDate = gameState.currentDate;

    // Initialize last update dates if not set
    if (!macro.lastGdpUpdate) macro.lastGdpUpdate = new Date(currentDate);
    if (!macro.lastInflationUpdate) macro.lastInflationUpdate = new Date(currentDate);
    if (!macro.lastUnemploymentUpdate) macro.lastUnemploymentUpdate = new Date(currentDate);
    if (!macro.lastInterestRateUpdate) macro.lastInterestRateUpdate = new Date(currentDate);
    if (!macro.lastBitcoinAdoptionUpdate) macro.lastBitcoinAdoptionUpdate = new Date(currentDate);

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
        const previousRate = macro.interestRate;
        updateInterestRates(macro);
        macro.lastInterestRateUpdate = new Date(currentDate);
        
        // Log interest rate change as event if it changed significantly
        if (Math.abs(macro.interestRate - previousRate) > 0.001) {
            // Event will be logged by GameLoop
        }
    }

    // Update market sentiment daily with small random changes (0-3%)
    updateMarketSentiment(macro);

    // Update Bitcoin adoption slowly (monotonically increasing, but can accelerate with events)
    updateBitcoinAdoption(macro, gameState);

    // Update fiat confidence (inversely correlated with bitcoin adoption, but loose with fluctuations)
    updateFiatConfidence(macro);

    // Check for monetary standard transitions
    checkMonetaryStandardTransition(macro, gameState);

    // Update cumulative inflation
    if (macro.monetaryStandard === 'fiat') {
        macro.cumulativeInflation += macro.inflationRate / 365;
    } else if (macro.monetaryStandard === 'bitcoin') {
        macro.yearsOnBtcStandard += 1 / 365;
        // Deflation increases purchasing power
        macro.cumulativeInflation -= macro.btcDeflationRate / 365;
    }
}

/**
 * Helper to ensure a date is a Date object
 */
function ensureDate(date: Date | string | undefined): Date {
    if (date instanceof Date) {
        return date;
    }
    if (typeof date === 'string') {
        return new Date(date);
    }
    return new Date(); // Fallback to current date
}

/**
 * Check if enough time has passed for quarterly update (3 months = ~91 days)
 */
function shouldUpdateQuarterly(lastUpdate: Date | string | undefined, currentDate: Date): boolean {
    const lastUpdateDate = ensureDate(lastUpdate);
    const daysSince = Math.floor((currentDate.getTime() - lastUpdateDate.getTime()) / (1000 * 60 * 60 * 24));
    return daysSince >= 91;
}

/**
 * Check if enough time has passed for monthly update (30 days)
 */
function shouldUpdateMonthly(lastUpdate: Date | string | undefined, currentDate: Date): boolean {
    const lastUpdateDate = ensureDate(lastUpdate);
    const daysSince = Math.floor((currentDate.getTime() - lastUpdateDate.getTime()) / (1000 * 60 * 60 * 24));
    return daysSince >= 30;
}

/**
 * Check if enough time has passed for Fed meeting (6 weeks = 42 days)
 */
function shouldUpdateFedMeeting(lastUpdate: Date | string | undefined, currentDate: Date): boolean {
    const lastUpdateDate = ensureDate(lastUpdate);
    const daysSince = Math.floor((currentDate.getTime() - lastUpdateDate.getTime()) / (1000 * 60 * 60 * 24));
    return daysSince >= 42;
}

/**
 * Update GDP growth rate
 */
function updateGDPGrowth(macro: MacroState): void {
    // GDP growth influenced by:
    // - AI productivity gains (positive)
    // - Unemployment (negative)
    // - Base growth rate

    const baseGrowth = 0.02; // 2% base
    const aiBoost = macro.aiProductivityGain * 0.1;
    const unemploymentPenalty = macro.unemploymentRate * -0.05;

    macro.gdpGrowthRate = Math.max(-0.05, Math.min(0.10,
        baseGrowth + aiBoost + unemploymentPenalty
    ));
}

/**
 * Update inflation rate
 * Updates monthly with small random changes
 */
function updateInflation(macro: MacroState): void {
    if (macro.monetaryStandard === 'fiat') {
        // Fiat: 2-8% inflation, varies with economic conditions
        const baseInflation = 0.03; // 3%
        const growthAdjustment = macro.gdpGrowthRate * 0.2;
        // Add small random monthly fluctuation (-0.5% to +0.5%)
        const randomChange = (Math.random() - 0.5) * 0.01;
        macro.inflationRate = Math.max(0.02, Math.min(0.08,
            baseInflation + growthAdjustment + randomChange
        ));
    } else if (macro.monetaryStandard === 'bitcoin') {
        // Bitcoin: 5-15% deflation (purchasing power gain)
        const baseDeflation = 0.10; // 10%
        const adoptionFactor = macro.bitcoinAdoption / 100;
        macro.btcDeflationRate = Math.max(0.05, Math.min(0.15,
            baseDeflation * (0.5 + adoptionFactor * 0.5)
        ));
        macro.inflationRate = -macro.btcDeflationRate; // Negative = deflation
    } else {
        // Transitional: mix of both
        macro.inflationRate = 0.01; // Low inflation
        macro.btcDeflationRate = 0.05;
    }
}

/**
 * Update interest rates
 */
function updateInterestRates(macro: MacroState): void {
    if (macro.monetaryStandard === 'fiat') {
        // Interest rates follow inflation (Taylor rule simplified)
        macro.interestRate = macro.inflationRate + 0.02; // 2% real rate
    } else if (macro.monetaryStandard === 'bitcoin') {
        // Under Bitcoin, rates must beat BTC appreciation
        macro.interestRate = macro.btcDeflationRate + 0.05; // 5% above BTC appreciation
    } else {
        // Transitional: moderate rates
        macro.interestRate = 0.06; // 6%
    }
}

/**
 * Update unemployment rate
 */
function updateUnemployment(macro: MacroState, gameState: GameState): void {
    // Unemployment influenced by:
    // - AI adoption (increases unemployment)
    // - Economic growth (decreases unemployment)
    // - Base rate

    const baseUnemployment = 0.05; // 5%
    const aiImpact = (macro.globalAIPopulation?.total || 0) / 1_000_000 * 0.001; // AI displaces jobs
    const growthImpact = -macro.gdpGrowthRate * 2; // Growth creates jobs

    macro.unemploymentRate = Math.max(0.02, Math.min(0.50,
        baseUnemployment + aiImpact + growthImpact
    ));
}

/**
 * Update market sentiment
 * Updates daily with small random changes (0-3%)
 */
function updateMarketSentiment(macro: MacroState): void {
    // Sentiment follows GDP growth and fear index
    const baseSentiment = 0.5; // Neutral
    const growthImpact = macro.gdpGrowthRate * 10; // Positive growth = positive sentiment
    const fearImpact = -macro.fearIndex * 0.5; // Fear = negative sentiment
    
    // Add daily random fluctuation (0-3% = 0 to 0.03)
    const randomChange = (Math.random() - 0.5) * 0.06; // -3% to +3%
    
    macro.marketSentiment = Math.max(0, Math.min(1,
        baseSentiment + growthImpact + fearImpact + randomChange
    ));
}

/**
 * Update Bitcoin adoption
 * Slowly increases, monotonically, but can accelerate with macro events
 */
function updateBitcoinAdoption(macro: MacroState, gameState: GameState): void {
    // Base slow growth: ~0.1% per month (very slow)
    const baseMonthlyGrowth = 0.001 / 30; // Daily growth
    
    // Accelerate if fiat confidence is low or if there are active events
    let growthMultiplier = 1.0;
    if (macro.fiatConfidence < 50) {
        growthMultiplier *= 2; // Double growth if fiat confidence is low
    }
    if (macro.activeEvents && macro.activeEvents.length > 0) {
        // Events can accelerate adoption
        growthMultiplier *= 1.5;
    }
    
    // Ensure it's monotonically increasing (never decreases)
    const dailyGrowth = baseMonthlyGrowth * growthMultiplier;
    macro.bitcoinAdoption = Math.min(100, macro.bitcoinAdoption + dailyGrowth);
}

/**
 * Update fiat confidence
 * Roughly inversely correlated with bitcoin adoption, but loose correlation with fluctuations
 */
function updateFiatConfidence(macro: MacroState): void {
    // Base inverse correlation: as bitcoin adoption increases, fiat confidence decreases
    const inverseCorrelation = 100 - (macro.bitcoinAdoption * 0.5); // Loose correlation (0.5x)
    
    // Add macro factor fluctuations (random walk)
    const randomFluctuation = (Math.random() - 0.5) * 10; // -5 to +5 points
    
    // Also influenced by inflation and economic stability
    const inflationImpact = macro.monetaryStandard === 'fiat' 
        ? (macro.inflationRate - 0.03) * -100 // High inflation reduces confidence
        : 0;
    
    macro.fiatConfidence = Math.max(0, Math.min(100,
        inverseCorrelation + randomFluctuation + inflationImpact
    ));
}

/**
 * Check for monetary standard transitions
 */
function checkMonetaryStandardTransition(macro: MacroState, gameState: GameState): void {
    const oldStandard = macro.monetaryStandard;

    if (macro.bitcoinAdoption > 60 && macro.fiatConfidence < 40) {
        macro.monetaryStandard = 'bitcoin';
    } else if (macro.bitcoinAdoption > 30 || macro.fiatConfidence < 60) {
        macro.monetaryStandard = 'transitional';
    } else {
        macro.monetaryStandard = 'fiat';
    }

    // Reset years on BTC standard if transitioning to it
    if (oldStandard !== 'bitcoin' && macro.monetaryStandard === 'bitcoin') {
        macro.yearsOnBtcStandard = 0;
    }

    // Update credit lines for all companies when standard changes
    if (oldStandard !== macro.monetaryStandard) {
        for (const company of gameState.companies.values()) {
            if (company.status === 'active') {
                updateCreditLine(company, macro);
            }
        }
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
            byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 },
        };
    }

    macro.globalAIPopulation.total = Math.floor(1_000_000 * growthFactor);
    macro.globalAIPopulation.byTier = {
        assistant: Math.floor(800_000 * growthFactor),
        worker: Math.floor(150_000 * growthFactor * Math.max(0, yearsSince2024 - 3) / 10),
        manager: Math.floor(40_000 * growthFactor * Math.max(0, yearsSince2024 - 11) / 10),
        executive: Math.floor(10_000 * growthFactor * Math.max(0, yearsSince2024 - 13) / 10),
    };

    // Update AI productivity gain
    const aiPerHuman = macro.globalAIPopulation.total / macro.laborForce;
    macro.aiProductivityGain = Math.min(1.0, aiPerHuman * 0.1); // Max 100% productivity gain
}
