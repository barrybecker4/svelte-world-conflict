/**
 * Whole-dollar (integer) normalization for money-like fields. Keeps portfolio units,
 * share prices as quotients, rates, percentages, tech progress maps, and BTC-denominated scales fractional.
 */

import type { Company, MacroState } from '#lib/game/types.js';
import { syncDebtAndCreditFromLoans } from '#lib/game/market/companyLoanLifecycle.js';

/** Round to nearest integer dollar (or whole unit for counts). Non-finite → 0. */
export function roundMoney(n: number): number {
    if (!Number.isFinite(n)) return 0;
    return Math.round(n);
}

function normalizeAmount(n: number, preserveFractional: boolean): number {
    if (!Number.isFinite(n)) return 0;
    return preserveFractional ? n : roundMoney(n);
}

/**
 * Round fiat / dollar-denominated company scalars and nested `dailyCosts`; does not process `activeLoans`.
 * When `activeLoans` is non-empty, skips `creditUsed` / `totalDebt` (handled by {@link normalizeCompanyLoansDollarFields}).
 */
export function normalizeCompanyDollarFields(company: Company, macro?: MacroState): void {
    const preserveFractionalBtc = macro?.monetaryStandard === 'bitcoin';
    company.cash = normalizeAmount(company.cash ?? 0, preserveFractionalBtc);
    company.creditLine = normalizeAmount(company.creditLine ?? 0, preserveFractionalBtc);
    const hasLoans = (company.activeLoans?.length ?? 0) > 0;
    if (!hasLoans) {
        company.creditUsed = normalizeAmount(company.creditUsed ?? 0, preserveFractionalBtc);
        company.totalDebt = normalizeAmount(company.totalDebt ?? 0, preserveFractionalBtc);
    }

    company.dailyRevenue = normalizeAmount(company.dailyRevenue ?? 0, preserveFractionalBtc);
    company.weeklyRevenue = normalizeAmount(company.weeklyRevenue ?? 0, preserveFractionalBtc);
    company.trailingAnnualRevenue = normalizeAmount(company.trailingAnnualRevenue ?? 0, preserveFractionalBtc);
    company.valuation = normalizeAmount(company.valuation ?? 0, preserveFractionalBtc);
    if (company.valuationAtStartOfYear != null) {
        company.valuationAtStartOfYear = normalizeAmount(company.valuationAtStartOfYear, preserveFractionalBtc);
    }
    if (company.taxesPaidDaily != null) {
        company.taxesPaidDaily = normalizeAmount(company.taxesPaidDaily, preserveFractionalBtc);
    }
    if (company.weeklyBudgetRemaining != null) {
        company.weeklyBudgetRemaining = normalizeAmount(company.weeklyBudgetRemaining, preserveFractionalBtc);
    }

    const dc = company.dailyCosts;
    if (dc) {
        dc.payroll = normalizeAmount(dc.payroll, preserveFractionalBtc);
        dc.aiServices = normalizeAmount(dc.aiServices, preserveFractionalBtc);
        dc.infrastructure = normalizeAmount(dc.infrastructure, preserveFractionalBtc);
        dc.debtService = normalizeAmount(dc.debtService, preserveFractionalBtc);
        dc.rdSpend = normalizeAmount(dc.rdSpend, preserveFractionalBtc);
        dc.marketingSpend = normalizeAmount(dc.marketingSpend, preserveFractionalBtc);
        if (dc.taxes != null) dc.taxes = normalizeAmount(dc.taxes, preserveFractionalBtc);
        dc.total = normalizeAmount(dc.total, preserveFractionalBtc);
    }

    if (company.humanWorkforce) {
        company.humanWorkforce.count = roundMoney(company.humanWorkforce.count);
        company.humanWorkforce.averageSalary = normalizeAmount(
            company.humanWorkforce.averageSalary,
            preserveFractionalBtc
        );
    }

    company.humanEmployees = roundMoney(company.humanEmployees ?? 0);

    const wb = company.weeklyBudget;
    if (wb?.stockBuybackAmount != null) {
        wb.stockBuybackAmount = roundMoney(wb.stockBuybackAmount);
    }

    const ts = company.techState;
    if (ts) {
        ts.cumulativeRDSpend = roundMoney(ts.cumulativeRDSpend ?? 0);
    }

    if (company.cumulativeSafetyResearch != null) {
        company.cumulativeSafetyResearch = roundMoney(company.cumulativeSafetyResearch);
    }

    if (company.humanityMetrics) {
        company.humanityMetrics.jobsCreatedNet = roundMoney(company.humanityMetrics.jobsCreatedNet ?? 0);
        company.humanityMetrics.massLayoffs = roundMoney(company.humanityMetrics.massLayoffs ?? 0);
    }

    if (company.recurringBuyYearRollup) {
        company.recurringBuyYearRollup.totalSpent = roundMoney(company.recurringBuyYearRollup.totalSpent);
        const spent = company.recurringBuyYearRollup.spentByAsset;
        if (spent) {
            for (const key of Object.keys(spent) as (keyof typeof spent)[]) {
                const v = spent[key];
                if (typeof v === 'number') spent[key] = roundMoney(v);
            }
        }
    }

    if (company.recurringAssetBuys) {
        for (const e of company.recurringAssetBuys) {
            e.amount = roundMoney(e.amount);
        }
    }
}

/** Round loan principal/payment/week counts and re-sync aggregate debt from principals. */
export function normalizeCompanyLoansDollarFields(company: Company): void {
    const loans = company.activeLoans;
    if (!loans?.length) {
        company.totalDebt = roundMoney(company.totalDebt ?? 0);
        company.creditUsed = roundMoney(company.creditUsed ?? 0);
        return;
    }
    for (const L of loans) {
        L.principalRemaining = roundMoney(L.principalRemaining);
        L.originalPrincipal = roundMoney(L.originalPrincipal);
        L.weeklyPayment = roundMoney(L.weeklyPayment);
        L.weeksRemaining = Math.max(0, roundMoney(L.weeksRemaining));
    }
    syncDebtAndCreditFromLoans(company);
}

/**
 * Full company normalization: dollar fields, loans, then `sharesOutstanding` and `sharePrice` from rounded valuation.
 */
export function normalizeCompanyMoneyFields(company: Company, macro?: MacroState): void {
    normalizeCompanyDollarFields(company, macro);
    normalizeCompanyLoansDollarFields(company);

    company.sharesOutstanding = Math.max(0, roundMoney(company.sharesOutstanding ?? 0));

    const so = company.sharesOutstanding;
    if (so > 0) {
        company.sharePrice = company.valuation / so;
    }

    const preserveFractionalBtc = macro?.monetaryStandard === 'bitcoin';
    company.netWorth = normalizeAmount(company.netWorth ?? 0, preserveFractionalBtc);
}

/** Large USD-scale aggregates and whole-person counts on macro. Skips BTC-denominated scalars and rates. */
export function normalizeMacroWholeUnitFields(macro: MacroState): void {
    macro.globalGdp = roundMoney(macro.globalGdp ?? 0);
    macro.aggregateWealth = roundMoney(macro.aggregateWealth ?? 0);
    macro.previousAggregateWealth = roundMoney(macro.previousAggregateWealth ?? 0);
    macro.ubiAmount = roundMoney(macro.ubiAmount ?? 0);
    macro.laborForce = roundMoney(macro.laborForce ?? 0);
    macro.globalPopulation = roundMoney(macro.globalPopulation ?? 0);
    macro.biologicalHumanPopulation = roundMoney(macro.biologicalHumanPopulation ?? macro.globalPopulation ?? 0);
    macro.digitalHumanPopulation = roundMoney(macro.digitalHumanPopulation ?? 0);
    macro.globalPopulation = macro.biologicalHumanPopulation + macro.digitalHumanPopulation;

    const gap = macro.globalAIPopulation;
    if (gap) {
        gap.total = roundMoney(gap.total);
        gap.byTier.assistant = roundMoney(gap.byTier.assistant);
        gap.byTier.worker = roundMoney(gap.byTier.worker);
        gap.byTier.manager = roundMoney(gap.byTier.manager);
        gap.byTier.executive = roundMoney(gap.byTier.executive);
    }
}

/** @deprecated Prefer {@link normalizeMacroWholeUnitFields} */
export const normalizeMacroMoneyAggregates = normalizeMacroWholeUnitFields;
