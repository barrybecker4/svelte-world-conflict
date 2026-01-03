// Macro economic simulation and updates

import type { MacroState, GameState } from './types';
import { updateCreditLine } from './loans';

/**
 * Update macro economic indicators
 * Called daily in simulation
 */
export function updateMacroEconomy(macro: MacroState, gameState: GameState): void {
    // Update GDP growth based on AI productivity and unemployment
    updateGDPGrowth(macro);
    
    // Update inflation based on monetary standard
    updateInflation(macro);
    
    // Update interest rates (simplified: follows inflation)
    updateInterestRates(macro);
    
    // Update unemployment based on AI adoption and economic growth
    updateUnemployment(macro, gameState);
    
    // Update market sentiment (simplified: follows GDP growth)
    updateMarketSentiment(macro);
    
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
 */
function updateInflation(macro: MacroState): void {
    if (macro.monetaryStandard === 'fiat') {
        // Fiat: 2-8% inflation, varies with economic conditions
        const baseInflation = 0.03; // 3%
        const growthAdjustment = macro.gdpGrowthRate * 0.2;
        macro.inflationRate = Math.max(0.02, Math.min(0.08, 
            baseInflation + growthAdjustment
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
 */
function updateMarketSentiment(macro: MacroState): void {
    // Sentiment follows GDP growth and fear index
    const baseSentiment = 0.5; // Neutral
    const growthImpact = macro.gdpGrowthRate * 10; // Positive growth = positive sentiment
    const fearImpact = -macro.fearIndex * 0.5; // Fear = negative sentiment
    
    macro.marketSentiment = Math.max(0, Math.min(1,
        baseSentiment + growthImpact + fearImpact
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

