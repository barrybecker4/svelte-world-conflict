/**
 * Handles daily company updates (financials, valuation, metrics)
 */

import { v4 as uuidv4 } from 'uuid';
import type { GameState, Company, BankruptcyCause, DailyCosts } from '$lib/game/types';
import { calculateDailyRevenue, calculateDailyCosts, calculateValuation } from '$lib/game/company/formulas';
import { calculatePortfolioValue } from '$lib/game/market/investments';
import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
import { appendEvent } from '$lib/game/utils/eventLogUtils';

/**
 * Update a single company for one day
 */
export function updateCompany(company: Company, state: GameState): void {
    // Calculate revenue and costs
    const dailyRevenue = calculateDailyRevenue(company, state.macro);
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

    const startDate = state.config?.startDate ? new Date(state.config.startDate) : state.currentDate;
    const daysSinceStart = (state.currentDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);
    const inBankruptcyGracePeriod = daysSinceStart < 7;

    // CRITICAL: If valuation hits 0 or below, declare bankruptcy immediately
    // Bankruptcy is permanent - company cannot recover
    // Skip auto-bankruptcy in first 7 days to avoid first-tick valuation bugs at game start
    if (!inBankruptcyGracePeriod && (rawValuation <= 0 || prev <= 0)) {
        company.status = 'bankrupt';
        company.valuation = 0;
        company.sharePrice = 0;

        // Determine and record the cause of bankruptcy
        company.bankruptcyCause = determineBankruptcyCause(
            company,
            state,
            prev,
            rawValuation,
            dailyRevenue,
            dailyCosts
        );
        appendEvent(state, {
            id: uuidv4(),
            type: 'company_bankrupt',
            timestamp: new Date(state.currentDate),
            title: 'Company Bankrupt',
            description: `${company.name} has gone bankrupt.`,
            companyId: company.id,
            companyName: company.name
        });
        return; // Stop all updates for bankrupt companies
    }

    // Damp daily valuation swings to avoid extreme share price volatility.
    // Allow moderate volatility (±15% max) with less smoothing for more realistic movement.
    // ALWAYS enforce minimum floor to prevent drops to 0
    const minValuation = prev * 0.1; // 10% of previous valuation floor
    const safeRawValuation = Math.max(minValuation, rawValuation);

    const MAX_DAILY_CHANGE = 0.15; // ±15% per (sim) day (increased from 10%)
    const min = prev * (1 - MAX_DAILY_CHANGE);
    const max = prev * (1 + MAX_DAILY_CHANGE);
    const capped = Math.max(min, Math.min(max, safeRawValuation));
    const alpha = 0.45; // Less smoothing (increased from 0.25) = more volatility
    company.valuation = prev * (1 - alpha) + capped * alpha;
    company.sharePrice = company.valuation / company.sharesOutstanding;

    // Share price below $0.001 triggers automatic bankruptcy (delisting threshold)
    // Skip in first 7 days to avoid first-tick bugs at game start
    const SHARE_PRICE_BANKRUPTCY_THRESHOLD = 0.001;
    if (!inBankruptcyGracePeriod && company.sharePrice < SHARE_PRICE_BANKRUPTCY_THRESHOLD) {
        company.status = 'bankrupt';
        company.valuation = 0;
        company.sharePrice = 0;
        company.bankruptcyCause = {
            type: 'market_forces',
            description: `Your company's stock price fell below $${SHARE_PRICE_BANKRUPTCY_THRESHOLD.toFixed(3)}, triggering automatic delisting and bankruptcy.`,
            details: {}
        };
        appendEvent(state, {
            id: uuidv4(),
            type: 'company_bankrupt',
            timestamp: new Date(state.currentDate),
            title: 'Company Bankrupt',
            description: `${company.name} has gone bankrupt.`,
            companyId: company.id,
            companyName: company.name
        });
        if (state.timeControl?.removePlayerVote) {
            state.timeControl.removePlayerVote(company.founderId);
        }
        company.timeVote = 0;
        return;
    }

    // Update net worth
    const portfolioValue = calculatePortfolioValue(company.portfolio, state.macro, state.companies);
    company.netWorth = company.cash + company.valuation + portfolioValue - company.totalDebt;

    // Update profit margin
    company.profitMargin = dailyRevenue > 0 ? (dailyRevenue - dailyCosts.total) / dailyRevenue : 0;

    // Update revenue growth rate
    company.revenueGrowthRate = CorporateCalculator.calculateRevenueGrowthRate(company);
}

/**
 * Calculate daily budget consumption (1/7th of weekly allocations)
 */
function calculateDailyBudgetConsumption(company: Company): number {
    const discretionary =
        company.weeklyBudgetRemaining !== undefined
            ? company.weeklyBudgetRemaining
            : CorporateCalculator.calculateDiscretionaryBudget(company);
    const totalPercent =
        company.weeklyBudget.rdPercent +
        company.weeklyBudget.marketingPercent +
        company.weeklyBudget.lobbyingPercent +
        company.weeklyBudget.engineeringPercent +
        company.weeklyBudget.manufacturingPercent +
        company.weeklyBudget.reservePercent;
    const weeklyAllocated = discretionary * (totalPercent / 100);
    return weeklyAllocated / 7; // 1/7th per day
}

function isEventWithinDays(eventTimestamp: Date | string, currentDate: Date, days: number): boolean {
    const eventDate = new Date(eventTimestamp);
    const daysDiff = (currentDate.getTime() - eventDate.getTime()) / (1000 * 60 * 60 * 24);
    return daysDiff <= days;
}

function findRecentMacroEventCause(state: GameState): BankruptcyCause | null {
    const recentBlackSwan = state.eventLog
        .filter(
            e =>
                isEventWithinDays(e.timestamp, state.currentDate, 7) &&
                (e.type === 'black_swan' || (e.severity != null && e.severity >= 4))
        )
        .slice(-3);
    if (recentBlackSwan.length > 0) {
        const e = recentBlackSwan[recentBlackSwan.length - 1];
        return {
            type: 'macro_event',
            description: `Your company's market valuation fell to zero. Even with cash on hand, the market viewed the company as worthless due to a major economic event: ${e.title}. ${e.description}`,
            details: { eventName: e.title, eventType: e.type }
        };
    }

    const recentMacro = state.eventLog
        .filter(
            e =>
                isEventWithinDays(e.timestamp, state.currentDate, 7) &&
                (e.type === 'fed_rate_change' || e.type === 'monetary_standard_change')
        )
        .slice(-1);
    if (recentMacro.length > 0) {
        const e = recentMacro[0];
        return {
            type: 'macro_event',
            description: `Your company's market valuation fell to zero. Even with cash on hand, the market viewed the company as worthless due to a macroeconomic change: ${e.title}. ${e.description}`,
            details: { eventName: e.title, eventType: e.type }
        };
    }
    return null;
}

function checkPlayerActionCause(
    company: Company,
    dailyRevenue: number,
    dailyCosts: DailyCosts
): BankruptcyCause | null {
    const costRevenueRatio = dailyCosts.total / (dailyRevenue || 1);
    if (costRevenueRatio > 1.5) {
        const highCostCategories: string[] = [];
        if (dailyCosts.payroll > dailyRevenue * 0.5) highCostCategories.push('excessive payroll');
        if (dailyCosts.aiServices > dailyRevenue * 0.3) highCostCategories.push('high AI service costs');
        if (dailyCosts.debtService > dailyRevenue * 0.2) highCostCategories.push('heavy debt burden');
        if (dailyCosts.rdSpend + dailyCosts.marketingSpend + dailyCosts.lobbyingSpend > dailyRevenue * 0.4) {
            highCostCategories.push('high discretionary spending');
        }
        if (highCostCategories.length > 0) {
            return {
                type: 'player_action',
                description: `Your company's market valuation fell to zero. Even with cash on hand, the market viewed the company as worthless because unsustainable costs exceeded revenue. Your budget allocations led to ${highCostCategories.join(', ')}.`,
                details: { actionType: 'budget_allocation' }
            };
        }
    }

    if (
        dailyRevenue < (company.trailingAnnualRevenue / 365) * 0.3 &&
        (company.productQuality < 30 || company.brandStrength < 30)
    ) {
        return {
            type: 'player_action',
            description: `Your company's market valuation fell to zero. Even with cash on hand, the market viewed the company as worthless due to declining revenue. Your low product quality (${company.productQuality.toFixed(1)}) and brand strength (${company.brandStrength.toFixed(1)}) caused customers to abandon your products.`,
            details: { actionType: 'insufficient_investment' }
        };
    }
    return null;
}

function checkOtherPlayerActionCause(company: Company, state: GameState): BankruptcyCause | null {
    const recentProposals = Array.from(state.proposals.values()).filter(
        p =>
            isEventWithinDays(p.createdAt, state.currentDate, 7) &&
            (p.fromPlayerId === company.founderId || p.toPlayerId === company.founderId)
    );

    if (recentProposals.length === 0) return null;

    const latest = recentProposals[recentProposals.length - 1];
    const otherPlayerId = latest.fromPlayerId === company.founderId ? latest.toPlayerId : latest.fromPlayerId;
    const otherCompany = Array.from(state.companies.values()).find(c => c.founderId === otherPlayerId);

    if (otherCompany) {
        return {
            type: 'other_player_action',
            description: `Your company's market valuation fell to zero. Even with cash on hand, the market viewed the company as worthless following a business proposal from ${otherCompany.name}. The proposal may have disrupted your operations or market position.`,
            details: { actionType: 'proposal', playerName: otherCompany.name }
        };
    }
    return null;
}

function determineBankruptcyCause(
    company: Company,
    state: GameState,
    _previousValuation: number,
    _rawValuation: number,
    dailyRevenue: number,
    dailyCosts: DailyCosts
): BankruptcyCause {
    return (
        findRecentMacroEventCause(state) ??
        checkPlayerActionCause(company, dailyRevenue, dailyCosts) ??
        checkOtherPlayerActionCause(company, state) ?? {
            type: 'market_forces',
            description:
                "Your company's market valuation fell to zero. Even with cash on hand, the market viewed the company as worthless due to market forces. Revenue declined while costs remained high. This could be due to increased competition, changing market conditions, or natural business cycles.",
            details: {}
        }
    );
}
