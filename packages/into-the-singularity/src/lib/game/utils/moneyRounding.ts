/**
 * Whole-dollar (integer) normalization for money-like fields. Keeps portfolio units,
 * share prices as quotients, rates, percentages, tech progress maps, and BTC-denominated scales fractional.
 */

import type { Company, MacroState } from '$lib/game/types';
import { syncDebtAndCreditFromLoans } from '$lib/game/market/companyLoanLifecycle';

/** Round to nearest integer dollar (or whole unit for counts). Non-finite → 0. */
export function roundMoney(n: number): number {
    if (!Number.isFinite(n)) return 0;
    return Math.round(n);
}

/**
 * Round fiat / dollar-denominated company scalars and nested `dailyCosts`; does not process `activeLoans`.
 * When `activeLoans` is non-empty, skips `creditUsed` / `totalDebt` (handled by {@link normalizeCompanyLoansDollarFields}).
 */
export function normalizeCompanyDollarFields(company: Company): void {
    company.cash = roundMoney(company.cash ?? 0);
    company.creditLine = roundMoney(company.creditLine ?? 0);
    const hasLoans = (company.activeLoans?.length ?? 0) > 0;
    if (!hasLoans) {
        company.creditUsed = roundMoney(company.creditUsed ?? 0);
        company.totalDebt = roundMoney(company.totalDebt ?? 0);
    }

    company.dailyRevenue = roundMoney(company.dailyRevenue ?? 0);
    company.weeklyRevenue = roundMoney(company.weeklyRevenue ?? 0);
    company.trailingAnnualRevenue = roundMoney(company.trailingAnnualRevenue ?? 0);
    company.valuation = roundMoney(company.valuation ?? 0);
    if (company.valuationAtStartOfYear != null) {
        company.valuationAtStartOfYear = roundMoney(company.valuationAtStartOfYear);
    }
    if (company.taxesPaidDaily != null) company.taxesPaidDaily = roundMoney(company.taxesPaidDaily);
    if (company.weeklyBudgetRemaining != null) {
        company.weeklyBudgetRemaining = roundMoney(company.weeklyBudgetRemaining);
    }

    const dc = company.dailyCosts;
    if (dc) {
        dc.payroll = roundMoney(dc.payroll);
        dc.aiServices = roundMoney(dc.aiServices);
        dc.infrastructure = roundMoney(dc.infrastructure);
        dc.debtService = roundMoney(dc.debtService);
        dc.rdSpend = roundMoney(dc.rdSpend);
        dc.marketingSpend = roundMoney(dc.marketingSpend);
        if (dc.taxes != null) dc.taxes = roundMoney(dc.taxes);
        dc.total = roundMoney(dc.total);
    }

    if (company.humanWorkforce) {
        company.humanWorkforce.count = roundMoney(company.humanWorkforce.count);
        company.humanWorkforce.averageSalary = roundMoney(company.humanWorkforce.averageSalary);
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
export function normalizeCompanyMoneyFields(company: Company): void {
    normalizeCompanyDollarFields(company);
    normalizeCompanyLoansDollarFields(company);

    company.sharesOutstanding = Math.max(0, roundMoney(company.sharesOutstanding ?? 0));

    const so = company.sharesOutstanding;
    if (so > 0) {
        company.sharePrice = company.valuation / so;
    }

    company.netWorth = roundMoney(company.netWorth ?? 0);
}

/** Large USD-scale aggregates and whole-person counts on macro. Skips BTC-denominated scalars and rates. */
export function normalizeMacroWholeUnitFields(macro: MacroState): void {
    macro.globalGdp = roundMoney(macro.globalGdp ?? 0);
    macro.aggregateWealth = roundMoney(macro.aggregateWealth ?? 0);
    macro.previousAggregateWealth = roundMoney(macro.previousAggregateWealth ?? 0);
    macro.ubiAmount = roundMoney(macro.ubiAmount ?? 0);
    macro.laborForce = roundMoney(macro.laborForce ?? 0);
    macro.globalPopulation = roundMoney(macro.globalPopulation ?? 0);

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
