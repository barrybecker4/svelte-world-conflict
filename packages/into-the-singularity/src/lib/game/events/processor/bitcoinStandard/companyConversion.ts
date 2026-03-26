import type { Company, GameState, MacroState } from '../../../types';
import { calculateValuation } from '../../../company/formulas';
import { calculatePortfolioValue } from '../../../market/investments';
import { resolveCompaniesMap } from '../../../state/resolveCompaniesMap';

function dividePositiveFieldByBitcoinPrice(value: number, effectiveBitcoinPrice: number): number {
    if (value <= 0) return value;
    return value / effectiveBitcoinPrice;
}

function convertCompanyDailyCostsToBitcoin(company: Company, effectiveBitcoinPrice: number): void {
    const dailyCosts = company.dailyCosts;
    if (!dailyCosts || typeof dailyCosts !== 'object') return;
    dailyCosts.payroll = dailyCosts.payroll / effectiveBitcoinPrice;
    dailyCosts.aiServices = dailyCosts.aiServices / effectiveBitcoinPrice;
    dailyCosts.infrastructure = dailyCosts.infrastructure / effectiveBitcoinPrice;
    dailyCosts.debtService = dailyCosts.debtService / effectiveBitcoinPrice;
    dailyCosts.rdSpend = dailyCosts.rdSpend / effectiveBitcoinPrice;
    dailyCosts.marketingSpend = dailyCosts.marketingSpend / effectiveBitcoinPrice;
    dailyCosts.total = dailyCosts.total / effectiveBitcoinPrice;
}

function updateCompanySharePrice(company: Company): void {
    const sharesOutstanding = company.sharesOutstanding ?? 0;
    if (sharesOutstanding <= 0) return;
    company.sharePrice = company.valuation / sharesOutstanding;
}

function updateCompanyNetWorth(
    company: Company,
    macro: MacroState,
    companies: Map<string, Company>,
    effectiveBitcoinPrice: number
): void {
    const portfolio = company.portfolio;
    const portfolioValue = portfolio ? calculatePortfolioValue(portfolio, macro, companies) : 0;
    company.netWorth =
        company.cash + company.valuation + portfolioValue / effectiveBitcoinPrice - (company.totalDebt ?? 0);
}

function convertCompanyToBitcoin(
    company: Company,
    macro: MacroState,
    companies: Map<string, Company>,
    effectiveBitcoinPrice: number
): void {
    company.cash = company.cash / effectiveBitcoinPrice;
    company.totalDebt = dividePositiveFieldByBitcoinPrice(company.totalDebt, effectiveBitcoinPrice);
    company.creditUsed = dividePositiveFieldByBitcoinPrice(company.creditUsed, effectiveBitcoinPrice);
    company.creditLine = dividePositiveFieldByBitcoinPrice(company.creditLine, effectiveBitcoinPrice);
    company.valuation = company.valuation / effectiveBitcoinPrice;
    company.valuationAtStartOfYear = company.valuationAtStartOfYear / effectiveBitcoinPrice;
    company.trailingAnnualRevenue = dividePositiveFieldByBitcoinPrice(
        company.trailingAnnualRevenue,
        effectiveBitcoinPrice
    );
    company.weeklyRevenue = dividePositiveFieldByBitcoinPrice(company.weeklyRevenue, effectiveBitcoinPrice);
    company.weeklyBudgetRemaining = dividePositiveFieldByBitcoinPrice(
        company.weeklyBudgetRemaining,
        effectiveBitcoinPrice
    );
    if (company.dailyRevenue != null && company.dailyRevenue !== 0) {
        company.dailyRevenue = company.dailyRevenue / effectiveBitcoinPrice;
    }
    convertCompanyDailyCostsToBitcoin(company, effectiveBitcoinPrice);
    updateCompanySharePrice(company);
    const technologyState = company.techState;
    if (technologyState?.cumulativeRDSpend != null && technologyState.cumulativeRDSpend > 0) {
        technologyState.cumulativeRDSpend = technologyState.cumulativeRDSpend / effectiveBitcoinPrice;
    }
    updateCompanyNetWorth(company, macro, companies, effectiveBitcoinPrice);
}

export function convertCashToBitcoinForAllCompanies(state: GameState, effectiveBitcoinPrice: number): void {
    if (effectiveBitcoinPrice <= 0) return;
    const companies = resolveCompaniesMap(state);
    for (const company of companies.values()) {
        convertCompanyToBitcoin(company, state.macro, companies, effectiveBitcoinPrice);
    }
}

export function mergePortfolioBitcoinIntoCashForAllCompanies(state: GameState): void {
    const companies = resolveCompaniesMap(state);
    for (const company of companies.values()) {
        const portfolio = company.portfolio;
        if (!portfolio || typeof portfolio !== 'object') continue;
        const bitcoin = portfolio.bitcoin ?? 0;
        if (bitcoin <= 0) continue;
        company.cash += bitcoin;
        portfolio.bitcoin = 0;
    }
}

function updateCompanySharePriceAtBitcoinTransition(
    company: Company,
    macro: MacroState,
    companies: Map<string, Company>
): void {
    if (company.status !== 'active') return;
    const sharesOutstanding = company.sharesOutstanding ?? 0;
    if (sharesOutstanding <= 0) return;
    const nextValuation = calculateValuation(company, macro);
    if (nextValuation <= 0) {
        if (Number.isFinite(company.sharePrice) && company.sharePrice > 0) {
            company.sharePriceAtBtcTransition = company.sharePrice;
        }
        return;
    }
    const nextSharePrice = nextValuation / sharesOutstanding;
    company.sharePriceAtBtcTransition = nextSharePrice;
    company.valuation = nextValuation;
    company.valuationAtStartOfYear = nextValuation;
    company.sharePrice = nextSharePrice;
    const portfolioValue = calculatePortfolioValue(company.portfolio, macro, companies);
    company.netWorth = company.cash + nextValuation + portfolioValue - (company.totalDebt ?? 0);
}

export function setSharePriceAtBitcoinTransitionForAllCompanies(state: GameState): void {
    const companies = resolveCompaniesMap(state);
    for (const company of companies.values()) {
        updateCompanySharePriceAtBitcoinTransition(company, state.macro, companies);
    }
}
