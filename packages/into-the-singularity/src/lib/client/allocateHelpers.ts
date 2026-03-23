import type { Company, WeeklyBudget } from '$lib/game/types';
import { MIN_SHARES_OUTSTANDING } from '$lib/game/constants/gameConstants';

export { MIN_SHARES_OUTSTANDING };

export interface BuybackPreviewSuccess {
    sharesRetired: number;
    newPrice: number;
    valid: boolean;
}

export interface BuybackPreviewError {
    error: string;
}

export function computeBuybackPreview(
    company: Company | null,
    amount: number,
    minShares: number = MIN_SHARES_OUTSTANDING
): BuybackPreviewSuccess | BuybackPreviewError | null {
    if (!company || company.status !== 'active') return null;
    if (amount <= 0 || company.sharePrice <= 0) return null;
    const sharesRetired = Math.floor(amount / company.sharePrice);
    if (sharesRetired <= 0) return null;
    const newShares = company.sharesOutstanding - sharesRetired;
    if (newShares < minShares) {
        return { error: `Would reduce shares below minimum (${minShares.toLocaleString()})` };
    }
    const newPrice = company.valuation / newShares;
    return { sharesRetired, newPrice, valid: amount <= company.cash };
}

/** Compare submitted vs server weekly budget for ack-after-submit (tolerates float noise). */
export function weeklyBudgetEquals(a: WeeklyBudget, b: WeeklyBudget): boolean {
    const tol = 1e-4;
    const numKeys = [
        'rdPercent',
        'marketingPercent',
        'engineeringPercent',
        'manufacturingPercent',
        'aiPayrollPercent',
        'loanRequest',
        'loanRepayment'
    ] as const;
    for (const k of numKeys) {
        if (Math.abs((a[k] ?? 0) - (b[k] ?? 0)) > tol) return false;
    }
    if (Math.abs((a.stockBuybackAmount ?? 0) - (b.stockBuybackAmount ?? 0)) > tol) return false;
    const ha = a.hiringPlan;
    const hb = b.hiringPlan;
    const hp = ['humans', 'aiAssistants', 'aiWorkers', 'aiManagers', 'aiExecutives'] as const;
    for (const k of hp) {
        if ((ha[k] ?? 0) !== (hb[k] ?? 0)) return false;
    }
    return JSON.stringify(a.investmentOrders) === JSON.stringify(b.investmentOrders);
}

export function normalizeBudgetPercentages(budget: WeeklyBudget): WeeklyBudget {
    const allocated =
        budget.rdPercent +
        budget.marketingPercent +
        budget.engineeringPercent +
        budget.manufacturingPercent;
    if (allocated <= 100) return budget;
    const scale = 100 / allocated;
    return {
        ...budget,
        rdPercent: budget.rdPercent * scale,
        marketingPercent: budget.marketingPercent * scale,
        engineeringPercent: budget.engineeringPercent * scale,
        manufacturingPercent: budget.manufacturingPercent * scale
    };
}
