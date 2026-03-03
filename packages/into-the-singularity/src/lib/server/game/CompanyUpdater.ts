/**
 * Handles daily company updates (financials, valuation, metrics)
 */

import { v4 as uuidv4 } from 'uuid';
import type { GameState, Company, DailyCosts } from '$lib/game/types';
import { getReservePercent } from '$lib/game/types';
import { calculateDailyRevenue, calculateDailyCosts, calculateValuation } from '$lib/game/company/formulas';
import { IDIOSYNCRATIC_DAILY_VARIANCE, VALUATION_SMOOTHING_ALPHA } from '$lib/game/constants/gameConstants';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import { calculatePortfolioValue } from '$lib/game/market/investments';
import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
import { getDisplayCapSupply } from '$lib/game/utils/currencyDisplay';
import { appendEvent } from '$lib/game/utils/eventLogUtils';
import { determineBankruptcyCause } from './companyBankruptcyCause';

/**
 * Update a single company for one day
 */
export function updateCompany(company: Company, state: GameState): void {
    const dailyRevenue = calculateDailyRevenue(company, state.macro);
    const dailyCosts = calculateDailyCosts(company, state.macro);

    company.dailyRevenue = dailyRevenue;
    company.dailyCosts = dailyCosts;
    const netDaily = dailyRevenue - dailyCosts.total;
    if (state.macro.monetaryStandard === 'bitcoin') {
        const btcPrice = state.macro.assetPrices?.bitcoin ?? 1;
        company.cash += btcPrice > 0 ? netDaily / btcPrice : 0;
    } else {
        company.cash += netDaily;
    }

    if (company.status === 'bankrupt') return;

    company.weeklyRevenue += dailyRevenue;
    updateTrailingAnnualRevenue(company, dailyRevenue);

    const dayOfWeek = state.currentDate.getDay();
    if (dayOfWeek === 0) {
        const discretionary = CorporateCalculator.calculateSmoothedWeeklyDiscretionary(company, state.macro);
        company.weeklyBudgetRemaining = discretionary;
    } else {
        applyDailyBudgetConsumption(company, state.macro);
    }

    let rawValuation = calculateValuation(company, state.macro);
    if (state.macro.monetaryStandard === 'bitcoin') {
        const btcPrice = state.macro.assetPrices?.bitcoin ?? 1;
        if (btcPrice > 0) rawValuation = rawValuation / btcPrice;
    }
    let previousValuation = company.valuation;
    if (state.macro.monetaryStandard === 'bitcoin') {
        const cap = getDisplayCapSupply(state.macro);
        if (previousValuation > cap) {
            previousValuation = rawValuation;
        }
    }
    const config = state.config;
    const startDate = config?.startDate ? new Date(config.startDate) : state.currentDate;
    const currentTime = state.currentDate.getTime();
    const startTime = startDate.getTime();
    const daysSinceStart = (currentTime - startTime) / (1000 * 60 * 60 * 24);
    const inBankruptcyGracePeriod = daysSinceStart < 7;

    if (!inBankruptcyGracePeriod && (rawValuation <= 0 || previousValuation <= 0)) {
        declareValuationBankruptcy(company, state, previousValuation, rawValuation, dailyRevenue, dailyCosts);
        return;
    }

    const minValuation = previousValuation * 0.1;
    const safeRawValuation = Math.max(minValuation, rawValuation);
    const MAX_DAILY_CHANGE = 0.1;
    const min = previousValuation * (1 - MAX_DAILY_CHANGE);
    const max = previousValuation * (1 + MAX_DAILY_CHANGE);
    const capped = Math.max(min, Math.min(max, safeRawValuation));
    company.valuation =
        previousValuation * (1 - VALUATION_SMOOTHING_ALPHA) + capped * VALUATION_SMOOTHING_ALPHA;

    const seed = `${state.currentDate.toISOString().slice(0, 10)}-${company.id}`;
    const rng = new RandomNumberGenerator(seed);
    const noise = (rng.next() - 0.5) * 2;
    company.valuation *= 1 + noise * IDIOSYNCRATIC_DAILY_VARIANCE;

    company.sharePrice = company.valuation / company.sharesOutstanding;

    const SHARE_PRICE_BANKRUPTCY_THRESHOLD = 0.001;
    if (!inBankruptcyGracePeriod && company.sharePrice < SHARE_PRICE_BANKRUPTCY_THRESHOLD) {
        declareSharePriceBankruptcy(company, state);
        return;
    }

    const macro = state.macro;
    const companies = state.companies;
    const portfolioValue = calculatePortfolioValue(company.portfolio, macro, companies);
    if (macro.monetaryStandard === 'bitcoin') {
        const btcPrice = macro.assetPrices?.bitcoin ?? 1;
        company.netWorth =
            btcPrice > 0
                ? company.cash + company.valuation + portfolioValue / btcPrice - (company.totalDebt ?? 0)
                : company.cash - (company.totalDebt ?? 0);
    } else {
        company.netWorth = company.cash + company.valuation + portfolioValue - company.totalDebt;
    }

    const totalCosts = dailyCosts.total;
    company.profitMargin = dailyRevenue > 0 ? (dailyRevenue - totalCosts) / dailyRevenue : 0;
    company.revenueGrowthRate = CorporateCalculator.calculateRevenueGrowthRate(company);
}

function updateTrailingAnnualRevenue(company: Company, dailyRevenue: number): void {
    const annualized = dailyRevenue * 365;
    const previousTrailing = company.trailingAnnualRevenue;
    if (previousTrailing > 0) {
        const alphaRevenue = 0.08;
        const newTrailing = previousTrailing * (1 - alphaRevenue) + annualized * alphaRevenue;
        const floor = previousTrailing * 0.2;
        company.trailingAnnualRevenue = Math.max(newTrailing, floor);
        return;
    }
    company.trailingAnnualRevenue = Math.max(annualized, 1000);
}

function applyDailyBudgetConsumption(company: Company, macro: GameState['macro']): void {
    const consumption = calculateDailyBudgetConsumption(company, macro);
    const remaining = company.weeklyBudgetRemaining;
    if (remaining !== undefined) {
        company.weeklyBudgetRemaining = Math.max(0, remaining - consumption);
    }
}

function declareValuationBankruptcy(
    company: Company,
    state: GameState,
    previousValuation: number,
    rawValuation: number,
    dailyRevenue: number,
    dailyCosts: DailyCosts
): void {
    company.status = 'bankrupt';
    company.valuation = 0;
    company.sharePrice = 0;
    company.bankruptcyCause = determineBankruptcyCause(
        company,
        state,
        previousValuation,
        rawValuation,
        dailyRevenue,
        dailyCosts
    );
    appendBankruptEvent(state, company);
}

function declareSharePriceBankruptcy(company: Company, state: GameState): void {
    const SHARE_PRICE_BANKRUPTCY_THRESHOLD = 0.001;
    company.status = 'bankrupt';
    company.valuation = 0;
    company.sharePrice = 0;
    company.bankruptcyCause = {
        type: 'market_forces',
        description: `Your company's stock price fell below $${SHARE_PRICE_BANKRUPTCY_THRESHOLD.toFixed(3)}, triggering automatic delisting and bankruptcy.`,
        details: {}
    };
    appendBankruptEvent(state, company);
    const timeControl = state.timeControl;
    if (timeControl?.removePlayerVote) {
        timeControl.removePlayerVote(company.founderId);
    }
    company.timeVote = 0;
}

function appendBankruptEvent(state: GameState, company: Company): void {
    appendEvent(state, {
        id: uuidv4(),
        type: 'company_bankrupt',
        timestamp: new Date(state.currentDate),
        title: 'Company Bankrupt',
        description: `${company.name} has gone bankrupt.`,
        companyId: company.id,
        companyName: company.name
    });
}

/**
 * Calculate daily budget consumption (1/7th of weekly allocations)
 */
function calculateDailyBudgetConsumption(
    company: Company,
    macro?: GameState['macro']
): number {
    const discretionary =
        company.weeklyBudgetRemaining !== undefined
            ? company.weeklyBudgetRemaining
            : CorporateCalculator.calculateSmoothedWeeklyDiscretionary(company, macro);
    const weeklyBudget = company.weeklyBudget;
    const totalPercent =
        weeklyBudget.rdPercent +
        weeklyBudget.marketingPercent +
        weeklyBudget.engineeringPercent +
        weeklyBudget.manufacturingPercent +
        getReservePercent(weeklyBudget);
    const weeklyAllocated = discretionary * (totalPercent / 100);
    return weeklyAllocated / 7;
}
