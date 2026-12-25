/**
 * Handles daily company updates (financials, valuation, metrics)
 */

import { v4 as uuidv4 } from 'uuid';
import type { GameState, Company, DailyCosts } from '#lib/game/types.js';
import { getReservePercent } from '#lib/game/types.js';
import {
    calculateDailyRevenue,
    calculateDailyCosts,
    calculateValuation,
    calculateCorporateTaxes
} from '#lib/game/company/formulas.js';
import { IDIOSYNCRATIC_DAILY_VARIANCE, VALUATION_SMOOTHING_ALPHA } from '#lib/game/constants/gameConstants.js';
import {
    BTC_AVAILABLE_SUPPLY,
    EXTERNAL_BTC_HOLDING_FRACTION,
    SHARE_PRICE_WARNING_BASELINE_RATIO
} from '#lib/game/constants/bitcoinConstants.js';
import {
    getMinSharePriceBtcBankruptcy,
    getBaselineSharePriceForWarning,
    getDeflationAdjustedBaselineSharePriceForWarning
} from '#lib/game/company/purchasingPower.js';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import { calculatePortfolioValue } from '#lib/game/market/investments.js';
import { CorporateCalculator } from '#lib/game/company/CorporateCalculator.js';
import { appendEvent } from '#lib/game/utils/eventLogUtils.js';
import { declareValuationBankruptcy, declareSharePriceBankruptcy } from '#lib/game/lifecycle/companyBankruptcy.js';
import {
    getSharePriceWarningDescription,
    isSharePriceWarningOnCooldown,
    isWithinPostBitcoinStandardSharePriceWarningGrace,
    SHARE_PRICE_WARNING_ACTION_SUFFIX
} from '#lib/game/simulation/sharePriceWarnings.js';

const FIAT_SHARE_PRICE_BANKRUPTCY_THRESHOLD = 0.01;

/**
 * Automatic bankruptcy is meant for insolvent shells, not firms with real equity but a collapsed
 * valuation or quote (e.g. negative operating cash beside a huge portfolio, or a huge share count).
 */
const BANKRUPTCY_WAIVER_VALUATION_VS_ANNUAL_COSTS = 3;
const BANKRUPTCY_WAIVER_NET_WORTH_RUNWAY_MULTIPLE = 4;
const BANKRUPTCY_WAIVER_MAX_DEBT_FRACTION_OF_NET_WORTH = 0.08;
const BANKRUPTCY_WAIVER_MAX_DEBT_VS_ANNUAL_COSTS = 0.5;

function shouldWaiveAutomaticBankruptcyForStrongFundamentals(
    company: Company,
    state: GameState,
    dailyCosts: DailyCosts
): boolean {
    const debt = company.totalDebt ?? 0;
    const annualCosts = (dailyCosts.total ?? 0) * 365;
    if (!Number.isFinite(annualCosts) || annualCosts < 0) return false;

    const portfolio = company.portfolio;
    const portfolioValue = portfolio ? calculatePortfolioValue(portfolio, state.macro, state.companies) : 0;
    const valuation = Number.isFinite(company.valuation) ? company.valuation : 0;
    const cash = company.cash ?? 0;
    const netWorth = cash + valuation + portfolioValue - debt;
    if (netWorth <= 0) return false;

    const debtLight =
        debt <=
        Math.max(
            annualCosts * BANKRUPTCY_WAIVER_MAX_DEBT_VS_ANNUAL_COSTS,
            netWorth * BANKRUPTCY_WAIVER_MAX_DEBT_FRACTION_OF_NET_WORTH
        );
    if (!debtLight) return false;

    if (annualCosts <= 0) return true;
    const valuationVsBurn = valuation >= annualCosts * BANKRUPTCY_WAIVER_VALUATION_VS_ANNUAL_COSTS;
    const netWorthRunway = netWorth >= annualCosts * BANKRUPTCY_WAIVER_NET_WORTH_RUNWAY_MULTIPLE;
    return valuationVsBurn || netWorthRunway;
}

function shouldWaiveSharePriceDelisting(company: Company, state: GameState, dailyCosts: DailyCosts): boolean {
    const netCash = company.cash - (company.totalDebt ?? 0);
    const annualCosts = (dailyCosts.total ?? 0) * 365;
    const cashSolvent = netCash >= 0 && company.cash >= annualCosts;
    return cashSolvent || shouldWaiveAutomaticBankruptcyForStrongFundamentals(company, state, dailyCosts);
}

export interface UpdateCompanyOptions {
    /** Previous tick share price; when provided and we declare share-price bankruptcy, we may append a share_price_warning first if we crossed the 20% threshold. */
    previousSharePrice?: number;
}

/**
 * Update a single company for one day
 */
export function updateCompany(company: Company, state: GameState, options?: UpdateCompanyOptions): void {
    const dailyRevenue = calculateDailyRevenue(company, state.macro);
    const preTaxDailyCosts = calculateDailyCosts(company, state.macro);
    const taxBreakdown = calculateCorporateTaxes(company, state.macro, dailyRevenue, preTaxDailyCosts.total);
    const dailyCosts: DailyCosts = {
        ...preTaxDailyCosts,
        taxes: taxBreakdown.totalDailyTax,
        total: preTaxDailyCosts.total + taxBreakdown.totalDailyTax
    };

    company.dailyRevenue = dailyRevenue;
    company.dailyCosts = dailyCosts;
    company.taxesPaidDaily = taxBreakdown.totalDailyTax;
    company.effectiveCorporateTaxRate = taxBreakdown.effectiveRate;
    company.statutoryCorporateTaxRate = taxBreakdown.statutoryBracketRate;
    const netDaily = dailyRevenue - dailyCosts.total;
    company.profitMargin = dailyRevenue > 0 ? netDaily / dailyRevenue : 0;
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
            previousValuation = Math.min(rawValuation, cap);
        }
    }
    const config = state.config;
    const startDate = config?.startDate ? new Date(config.startDate) : state.currentDate;
    const currentTime = state.currentDate.getTime();
    const startTime = startDate.getTime();
    const daysSinceStart = (currentTime - startTime) / (1000 * 60 * 60 * 24);
    const inBankruptcyGracePeriod = daysSinceStart < 7;

    if (
        !inBankruptcyGracePeriod &&
        (rawValuation <= 0 || previousValuation <= 0) &&
        !shouldWaiveAutomaticBankruptcyForStrongFundamentals(company, state, dailyCosts)
    ) {
        declareValuationBankruptcy(company, state, previousValuation, rawValuation, dailyRevenue, dailyCosts);
        return;
    }
    // The daily change cap is relative, so a company that survived at zero could never recover.
    if (previousValuation <= 0) previousValuation = rawValuation;

    const minValuation = previousValuation * 0.1;
    const safeRawValuation = Math.max(minValuation, rawValuation);
    const MAX_DAILY_CHANGE = 0.1;
    const min = previousValuation * (1 - MAX_DAILY_CHANGE);
    const max = previousValuation * (1 + MAX_DAILY_CHANGE);
    const capped = Math.max(min, Math.min(max, safeRawValuation));
    company.valuation = previousValuation * (1 - VALUATION_SMOOTHING_ALPHA) + capped * VALUATION_SMOOTHING_ALPHA;

    const seed = `${state.currentDate.toISOString().slice(0, 10)}-${company.id}`;
    const rng = new RandomNumberGenerator(seed);
    const noise = (rng.next() - 0.5) * 2;
    company.valuation *= 1 + noise * IDIOSYNCRATIC_DAILY_VARIANCE;

    if (state.macro.monetaryStandard === 'bitcoin') {
        const supply = state.macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
        if (Number.isFinite(supply) && supply > 0 && Number.isFinite(company.valuation)) {
            company.valuation = Math.min(company.valuation, supply);
        }
    }

    company.sharePrice = company.valuation / company.sharesOutstanding;

    const macro = state.macro;
    const isBitcoinStandard = macro.monetaryStandard === 'bitcoin';
    let sharePriceBankrupt = false;
    if (!inBankruptcyGracePeriod) {
        if (isBitcoinStandard) {
            const baselineSharePrice = getBaselineSharePriceForWarning(company, macro, state.currentDate);
            const minSharePriceBtc = getMinSharePriceBtcBankruptcy(macro);
            sharePriceBankrupt = baselineSharePrice > 0 && company.sharePrice < baselineSharePrice * 0.01;
            if (!sharePriceBankrupt && company.sharePrice < minSharePriceBtc) {
                sharePriceBankrupt = true;
            }
            if (sharePriceBankrupt && shouldWaiveSharePriceDelisting(company, state, dailyCosts)) {
                sharePriceBankrupt = false;
            }
            if (sharePriceBankrupt) {
                const previousPrice = options?.previousSharePrice ?? company.sharePrice;
                const adjustedBaseline = getDeflationAdjustedBaselineSharePriceForWarning(
                    company,
                    macro,
                    state.currentDate
                );
                const nowMs = state.currentDate.getTime();
                const onCooldown = isSharePriceWarningOnCooldown(state.eventLog ?? [], nowMs);
                if (
                    !onCooldown &&
                    !isWithinPostBitcoinStandardSharePriceWarningGrace(macro, state.currentDate) &&
                    adjustedBaseline > 0 &&
                    previousPrice >= adjustedBaseline * SHARE_PRICE_WARNING_BASELINE_RATIO
                ) {
                    const warningDesc =
                        getSharePriceWarningDescription(company.name, company.sharePrice, true) +
                        SHARE_PRICE_WARNING_ACTION_SUFFIX;
                    appendEvent(state, {
                        id: uuidv4(),
                        type: 'share_price_warning',
                        timestamp: new Date(state.currentDate),
                        title: 'Stock Price Warning',
                        description: warningDesc,
                        companyId: company.id,
                        companyName: company.name,
                        data: { sharePrice: company.sharePrice }
                    });
                }
                const bankruptcySnapshot = { sharePrice: company.sharePrice, valuation: company.valuation };
                declareSharePriceBankruptcy(company, state, isBitcoinStandard, dailyCosts, bankruptcySnapshot);
                return;
            }
        } else {
            sharePriceBankrupt = company.sharePrice < FIAT_SHARE_PRICE_BANKRUPTCY_THRESHOLD;
            if (sharePriceBankrupt && shouldWaiveSharePriceDelisting(company, state, dailyCosts)) {
                sharePriceBankrupt = false;
            }
            if (sharePriceBankrupt) {
                const bankruptcySnapshot = { sharePrice: company.sharePrice, valuation: company.valuation };
                declareSharePriceBankruptcy(company, state, isBitcoinStandard, dailyCosts, bankruptcySnapshot);
                return;
            }
        }
    }

    const companies = state.companies;
    const portfolioValue = calculatePortfolioValue(company.portfolio, macro, companies);
    company.netWorth = company.cash + company.valuation + portfolioValue - (company.totalDebt ?? 0);

    company.revenueGrowthRate = CorporateCalculator.calculateRevenueGrowthRate(company);
}

function updateTrailingAnnualRevenue(
    company: Company,
    dailyRevenue: number,
    macro?: { monetaryStandard?: string }
): void {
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

/**
 * Calculate daily budget consumption (1/7th of weekly allocations)
 */
function calculateDailyBudgetConsumption(company: Company, macro?: GameState['macro']): number {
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
