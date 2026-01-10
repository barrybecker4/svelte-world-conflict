// Macro economic indicator update functions

import type { MacroState, GameState } from '../types';
import type { GlobalAIPopulation } from '../types/macro';
import { updateCreditLine } from '../loans';

/**
 * Update GDP growth rate
 */
export function updateGDPGrowth(macro: MacroState): void {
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
export function updateInflation(macro: MacroState): void {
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
export function updateInterestRates(macro: MacroState): void {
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
export function updateUnemployment(macro: MacroState, gameState: GameState): void {
    // Unemployment influenced by:
    // - AI adoption (increases unemployment)
    // - Economic growth (decreases unemployment)
    // - Base rate

    const baseUnemployment = 0.05; // 5%
    const aiPop = macro.globalAIPopulation as GlobalAIPopulation;
    const aiImpact = (aiPop?.total || 0) / 1_000_000 * 0.001; // AI displaces jobs
    const growthImpact = -macro.gdpGrowthRate * 2; // Growth creates jobs

    macro.unemploymentRate = Math.max(0.02, Math.min(0.50,
        baseUnemployment + aiImpact + growthImpact
    ));
}

/**
 * Update market sentiment
 * Updates daily with small random changes (0-3%)
 */
export function updateMarketSentiment(macro: MacroState): void {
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
export function updateBitcoinAdoption(macro: MacroState, gameState: GameState): void {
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
export function updateFiatConfidence(macro: MacroState): void {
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
export function checkMonetaryStandardTransition(macro: MacroState, gameState: GameState): void {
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
