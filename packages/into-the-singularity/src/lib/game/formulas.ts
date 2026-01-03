// Revenue and cost calculation formulas
// Phase 1: Stub implementations that return fixed values
// Phase 2: Full implementation with all multipliers

import type { Company, MacroState, DailyCosts } from './types';

/**
 * Calculate daily revenue for a company
 * Phase 1: Returns a fixed stub value
 * Phase 2: Will implement full formula with market share, TAM, quality, brand, etc.
 */
export function calculateDailyRevenue(
    company: Company,
    macro: MacroState,
    gameDate: Date
): number {
    // Phase 1 stub: Return fixed revenue based on industry
    // Phase 2 will implement: (marketShare/100) * industryTAM * qualityMult * brandMult * economyMult * locationMult
    const baseRevenue = 10_000; // $10k per day stub
    return baseRevenue;
}

/**
 * Calculate daily costs for a company
 * Phase 1: Returns a fixed stub value
 * Phase 2: Will implement full formula with payroll, AI services, infrastructure, debt, etc.
 */
export function calculateDailyCosts(company: Company, macro: MacroState): DailyCosts {
    // Phase 1 stub: Return fixed costs
    // Phase 2 will implement full cost calculation
    const stubTotal = 5_000; // $5k per day stub
    
    return {
        payroll: stubTotal * 0.4,
        aiServices: stubTotal * 0.1,
        infrastructure: stubTotal * 0.2,
        debtService: stubTotal * 0.1,
        rdSpend: stubTotal * 0.1,
        marketingSpend: stubTotal * 0.05,
        lobbyingSpend: stubTotal * 0.05,
        total: stubTotal,
    };
}

/**
 * Calculate company valuation
 * Phase 1: Returns a stub value
 * Phase 2: Will implement full formula with P/S ratios, growth premium, etc.
 */
export function calculateValuation(company: Company, macro: MacroState): number {
    // Phase 1 stub: Simple multiple of annual revenue
    // Phase 2 will implement: annualRevenue * industryPSRatio * growthPremium * profitFactor * techPremium
    return company.trailingAnnualRevenue * 5; // 5x revenue stub
}

