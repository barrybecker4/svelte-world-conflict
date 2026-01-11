/**
 * Handles daily company updates (financials, valuation, metrics)
 */

import type { GameState, Company } from '$lib/game/types';
import { calculateDailyRevenue, calculateDailyCosts, calculateValuation } from '$lib/game/formulas';
import { calculatePortfolioValue } from '$lib/game/investments';
import { CorporateCalculator } from '$lib/game/CorporateCalculator';
import { SHARES_OUTSTANDING } from '$lib/game/constants/gameConstants';

/**
 * Update a single company for one day
 */
export function updateCompany(company: Company, state: GameState): void {
    // Calculate revenue and costs
    const dailyRevenue = calculateDailyRevenue(company, state.macro, state.currentDate);
    const dailyCosts = calculateDailyCosts(company, state.macro);

    // Update company financials
    company.dailyRevenue = dailyRevenue;
    company.dailyCosts = dailyCosts;
    company.cash += dailyRevenue - dailyCosts.total;

    // If company is bankrupt, don't update anything - bankruptcy is permanent
    if (company.status === 'bankrupt') {
        return;
    }

    // Update trailing annual revenue (simplified: just accumulate)
    company.weeklyRevenue += dailyRevenue;
    // Smooth annualized revenue so it doesn't jump/reset to 0 with weeklyRevenue.
    // CRITICAL: Never let trailingAnnualRevenue decay below a safe minimum to prevent valuation drops to 0.
    const annualized = dailyRevenue * 365;
    const previousTrailing = company.trailingAnnualRevenue;
    if (previousTrailing > 0) {
        const alphaRevenue = 0.08; // Increased from 0.02 for faster updates
        const newTrailing = previousTrailing * (1 - alphaRevenue) + annualized * alphaRevenue;
        // Prevent decay: if new value is lower than previous, keep at least 50% of previous
        // This prevents temporary revenue dips from causing valuation collapse
        company.trailingAnnualRevenue = Math.max(newTrailing, previousTrailing * 0.5);
    } else {
        company.trailingAnnualRevenue = Math.max(annualized, 1000); // Minimum $1k annual revenue floor
    }

    // Consume 1/7th of weekly budget allocations each day
    const dayOfWeek = state.currentDate.getDay();
    if (dayOfWeek === 0) {
        // Sunday: Reset weekly budget remaining
        const discretionary = CorporateCalculator.calculateDiscretionaryBudget(company);
        company.weeklyBudgetRemaining = discretionary;
    } else {
        // Consume daily portion of budget
        const dailyBudgetConsumption = calculateDailyBudgetConsumption(company);
        if (company.weeklyBudgetRemaining !== undefined) {
            company.weeklyBudgetRemaining = Math.max(0, company.weeklyBudgetRemaining - dailyBudgetConsumption);
        }
    }

    // Update valuation
    const rawValuation = calculateValuation(company, state.macro);
    const prev = company.valuation;
    
    // CRITICAL: If valuation hits 0 or below, declare bankruptcy immediately
    // Bankruptcy is permanent - company cannot recover
    if (rawValuation <= 0 || prev <= 0) {
        company.status = 'bankrupt';
        company.valuation = 0;
        company.sharePrice = 0;
        return; // Stop all updates for bankrupt companies
    }
    
    // Damp daily valuation swings to avoid extreme share price volatility.
    // Allow moderate volatility (±15% max) with less smoothing for more realistic movement.
    // ALWAYS enforce minimum floor to prevent drops to 0
    const minValuation = prev * 0.10; // 10% of previous valuation floor
    const safeRawValuation = Math.max(minValuation, rawValuation);
    
    const MAX_DAILY_CHANGE = 0.15; // ±15% per (sim) day (increased from 10%)
    const min = prev * (1 - MAX_DAILY_CHANGE);
    const max = prev * (1 + MAX_DAILY_CHANGE);
    const capped = Math.max(min, Math.min(max, safeRawValuation));
    const alpha = 0.45; // Less smoothing (increased from 0.25) = more volatility
    company.valuation = prev * (1 - alpha) + capped * alpha;
    company.sharePrice = company.valuation / SHARES_OUTSTANDING;

    // Update net worth
    const portfolioValue = calculatePortfolioValue(company.portfolio, state.macro, state.companies);
    company.netWorth = company.cash + company.valuation + portfolioValue - company.totalDebt;

    // Update profit margin
    company.profitMargin = dailyRevenue > 0
        ? (dailyRevenue - dailyCosts.total) / dailyRevenue
        : 0;

    // Update revenue growth rate
    company.revenueGrowthRate = CorporateCalculator.calculateRevenueGrowthRate(company);
}

/**
 * Calculate daily budget consumption (1/7th of weekly allocations)
 */
function calculateDailyBudgetConsumption(company: Company): number {
    const discretionary = company.weeklyBudgetRemaining !== undefined 
        ? company.weeklyBudgetRemaining 
        : CorporateCalculator.calculateDiscretionaryBudget(company);
    const totalPercent = company.weeklyBudget.rdPercent + 
                        company.weeklyBudget.marketingPercent + 
                        company.weeklyBudget.lobbyingPercent + 
                        company.weeklyBudget.maWarChestPercent +
                        company.weeklyBudget.engineeringPercent +
                        company.weeklyBudget.manufacturingPercent +
                        company.weeklyBudget.reservePercent;
    const weeklyAllocated = discretionary * (totalPercent / 100);
    return weeklyAllocated / 7; // 1/7th per day
}
