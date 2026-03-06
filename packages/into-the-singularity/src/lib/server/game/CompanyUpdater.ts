/**
 * Handles daily company updates (financials, valuation, metrics)
 */

import { v4 as uuidv4 } from 'uuid';
import type { GameState, Company, DailyCosts } from '$lib/game/types';
import { getReservePercent } from '$lib/game/types';
import { calculateDailyRevenue, calculateDailyCosts, calculateValuation } from '$lib/game/company/formulas';
import { IDIOSYNCRATIC_DAILY_VARIANCE, VALUATION_SMOOTHING_ALPHA } from '$lib/game/constants/gameConstants';
import {
    BTC_AVAILABLE_SUPPLY,
    EXTERNAL_BTC_HOLDING_FRACTION,
    SHARE_PRICE_WARNING_BASELINE_RATIO
} from '$lib/game/constants/bitcoinConstants';
import {
    getMinSharePriceBtcBankruptcy,
    getBaselineSharePriceForWarning,
    getDeflationAdjustedBaselineSharePriceForWarning
} from '$lib/game/company/purchasingPower';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import { calculatePortfolioValue } from '$lib/game/market/investments';
import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
import { clearCompanyEmployees } from '$lib/game/company/clearCompanyEmployees';
import { appendEvent } from '$lib/game/utils/eventLogUtils';
import { determineBankruptcyCause } from './companyBankruptcyCause';

export interface UpdateCompanyOptions {
    /** Previous tick share price; when provided and we declare share-price bankruptcy, we may append a share_price_warning first if we crossed the 20% threshold. */
    previousSharePrice?: number;
}

/**
 * Update a single company for one day
 */
export function updateCompany(company: Company, state: GameState, options?: UpdateCompanyOptions): void {
    const dailyRevenue = calculateDailyRevenue(company, state.macro);
    const dailyCosts = calculateDailyCosts(company, state.macro);

    company.dailyRevenue = dailyRevenue;
    company.dailyCosts = dailyCosts;
    const netDaily = dailyRevenue - dailyCosts.total;
    company.cash += netDaily;

    if (company.status === 'bankrupt') return;

    company.weeklyRevenue += dailyRevenue;
    updateTrailingAnnualRevenue(company, dailyRevenue, state.macro);

    const dayOfWeek = state.currentDate.getDay();
    if (dayOfWeek === 0) {
        const discretionary = CorporateCalculator.calculateSmoothedWeeklyDiscretionary(company, state.macro);
        company.weeklyBudgetRemaining = discretionary;
    } else {
        applyDailyBudgetConsumption(company, state.macro);
    }

    const rawValuation = calculateValuation(company, state.macro);
    let previousValuation = company.valuation;
    if (state.macro.monetaryStandard === 'bitcoin') {
        const supply = state.macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
        const cap = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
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

    const macro = state.macro;
    const isBitcoinStandard = macro.monetaryStandard === 'bitcoin';
    let sharePriceBankrupt = false;
    if (!inBankruptcyGracePeriod) {
        if (isBitcoinStandard) {
            const baselineSharePrice = getBaselineSharePriceForWarning(
                company,
                macro,
                state.currentDate
            );
            const minSharePriceBtc = getMinSharePriceBtcBankruptcy(macro);
            sharePriceBankrupt =
                baselineSharePrice > 0 && company.sharePrice < baselineSharePrice * 0.01;
            if (!sharePriceBankrupt && company.sharePrice < minSharePriceBtc) {
                sharePriceBankrupt = true;
            }
            if (sharePriceBankrupt) {
                const netCash = company.cash - (company.totalDebt ?? 0);
                const annualCosts = (dailyCosts.total ?? 0) * 365;
                const cashSolvent = netCash >= 0 && company.cash >= annualCosts;
                if (cashSolvent) {
                    sharePriceBankrupt = false;
                }
            }
            if (sharePriceBankrupt) {
                const previousPrice = options?.previousSharePrice ?? company.sharePrice;
                const adjustedBaseline = getDeflationAdjustedBaselineSharePriceForWarning(
                    company,
                    macro,
                    state.currentDate
                );
                if (
                    adjustedBaseline > 0 &&
                    previousPrice >= adjustedBaseline * SHARE_PRICE_WARNING_BASELINE_RATIO
                ) {
                    const pct = Math.round(SHARE_PRICE_WARNING_BASELINE_RATIO * 100);
                    const warningDesc = `${company.name}'s stock has dropped to ${pct}% or less of its start-of-year level (current: ${company.sharePrice.toFixed(6)} BTC/share). Bankruptcy risk is imminent.`;
                    appendEvent(state, {
                        id: uuidv4(),
                        type: 'share_price_warning',
                        timestamp: new Date(state.currentDate),
                        title: 'Stock Price Warning',
                        description: `${warningDesc} Consider stock buybacks, selling parts of the company, or reviewing expense allocations.`,
                        companyId: company.id,
                        companyName: company.name,
                        data: { sharePrice: company.sharePrice }
                    });
                }
                declareSharePriceBankruptcy(company, state, isBitcoinStandard);
                return;
            }
        } else {
            sharePriceBankrupt = company.sharePrice < 0.001;
            if (sharePriceBankrupt) {
                const netCash = company.cash - (company.totalDebt ?? 0);
                const annualCosts = (dailyCosts.total ?? 0) * 365;
                if (netCash >= 0 && company.cash >= annualCosts) sharePriceBankrupt = false;
            }
            if (sharePriceBankrupt) {
                declareSharePriceBankruptcy(company, state, isBitcoinStandard);
                return;
            }
        }
    }

    const companies = state.companies;
    const portfolioValue = calculatePortfolioValue(company.portfolio, macro, companies);
    company.netWorth =
        company.cash + company.valuation + portfolioValue - (company.totalDebt ?? 0);

    const totalCosts = dailyCosts.total;
    company.profitMargin = dailyRevenue > 0 ? (dailyRevenue - totalCosts) / dailyRevenue : 0;
    company.revenueGrowthRate = CorporateCalculator.calculateRevenueGrowthRate(company);
}

function updateTrailingAnnualRevenue(company: Company, dailyRevenue: number, macro?: { monetaryStandard?: string }): void {
    const annualized = dailyRevenue * 365;
    const previousTrailing = company.trailingAnnualRevenue;
    const minFloor = macro?.monetaryStandard === 'bitcoin' ? 1e-6 : 1000;
    if (previousTrailing > 0) {
        const alphaRevenue = 0.08;
        const newTrailing = previousTrailing * (1 - alphaRevenue) + annualized * alphaRevenue;
        const floor = previousTrailing * 0.2;
        company.trailingAnnualRevenue = Math.max(newTrailing, floor);
        return;
    }
    company.trailingAnnualRevenue = Math.max(annualized, minFloor);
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
    const portfolioValue = calculatePortfolioValue(company.portfolio, state.macro, state.companies);
    company.netWorth =
        company.cash + 0 + portfolioValue - (company.totalDebt ?? 0);
    company.bankruptcyCause = determineBankruptcyCause(
        company,
        state,
        previousValuation,
        rawValuation,
        dailyRevenue,
        dailyCosts
    );
    clearCompanyEmployees(company);
    appendBankruptEvent(state, company);
}

function declareSharePriceBankruptcy(company: Company, state: GameState, isBitcoinStandard: boolean): void {
    company.status = 'bankrupt';
    company.valuation = 0;
    company.sharePrice = 0;
    const portfolioValue = calculatePortfolioValue(company.portfolio, state.macro, state.companies);
    company.netWorth =
        company.cash + 0 + portfolioValue - (company.totalDebt ?? 0);
    const desc = isBitcoinStandard
        ? "Your company's stock price fell below 1% of its start-of-year level, triggering automatic delisting and bankruptcy."
        : "Your company's stock price fell below $0.001, triggering automatic delisting and bankruptcy.";
    company.bankruptcyCause = {
        type: 'market_forces',
        description: desc,
        details: {}
    };
    clearCompanyEmployees(company);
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
