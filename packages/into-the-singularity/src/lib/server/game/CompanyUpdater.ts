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

    // Update trailing annual revenue (simplified: just accumulate)
    company.weeklyRevenue += dailyRevenue;
    company.trailingAnnualRevenue = company.weeklyRevenue * 52; // Rough estimate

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
    company.valuation = calculateValuation(company, state.macro);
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
