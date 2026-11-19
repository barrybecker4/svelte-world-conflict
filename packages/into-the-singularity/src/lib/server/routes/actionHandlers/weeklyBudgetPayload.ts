import type { HiringPlan, WeeklyBudget } from '#lib/game/types.js';
import { parseInvestmentOrdersArray } from './investmentOrderPayload';

function isFiniteNumber(n: unknown): n is number {
    return typeof n === 'number' && Number.isFinite(n);
}

function isNonNegativeFinite(n: unknown): n is number {
    return isFiniteNumber(n) && n >= 0;
}

function isPercent0to100(n: unknown): n is number {
    return isFiniteNumber(n) && n >= 0 && n <= 100;
}

function parseHiringPlan(raw: unknown, fallback: HiringPlan): HiringPlan | string {
    if (raw == null || typeof raw !== 'object') return 'Invalid budget: hiring plan must be an object';
    const r = raw as Record<string, unknown>;
    const keys = ['humans', 'aiAssistants', 'aiWorkers', 'aiManagers', 'aiExecutives'] as const;
    const out = { ...fallback };
    for (const k of keys) {
        const v = r[k];
        if (v === undefined) continue;
        if (!isNonNegativeFinite(v) || !Number.isInteger(v)) {
            return `Invalid budget: hiring plan ${k} must be a non-negative integer`;
        }
        out[k] = v;
    }
    return out;
}

/**
 * Validates client budget payload and merges onto previous budget.
 * Returns an error string if the payload is invalid.
 */
export function validateAndMergeWeeklyBudget(data: unknown, previous: WeeklyBudget): WeeklyBudget | string {
    if (data == null || typeof data !== 'object') {
        return 'Invalid budget: payload must be an object';
    }
    const d = data as Record<string, unknown>;

    const rdPercent = d.rdPercent;
    const marketingPercent = d.marketingPercent;
    const engineeringPercent = d.engineeringPercent;
    const manufacturingPercent = d.manufacturingPercent;
    const aiPayrollPercent = d.aiPayrollPercent;

    if (
        !isPercent0to100(rdPercent) ||
        !isPercent0to100(marketingPercent) ||
        !isPercent0to100(engineeringPercent) ||
        !isPercent0to100(manufacturingPercent) ||
        !isPercent0to100(aiPayrollPercent)
    ) {
        return 'Invalid budget: percentages must be numbers between 0 and 100';
    }

    const allocated = rdPercent + marketingPercent + engineeringPercent + manufacturingPercent;
    if (allocated > 100 + 1e-6) {
        return 'Invalid budget: R&D, Marketing, Engineering, and Manufacturing cannot sum to more than 100%';
    }

    const hiring =
        d.hiringPlan === undefined ? previous.hiringPlan : parseHiringPlan(d.hiringPlan, previous.hiringPlan);
    if (typeof hiring === 'string') return hiring;

    const orders =
        d.investmentOrders === undefined ? previous.investmentOrders : parseInvestmentOrdersArray(d.investmentOrders);
    if (typeof orders === 'string') return orders;

    let stockBuybackAmount = previous.stockBuybackAmount;
    if (d.stockBuybackAmount !== undefined) {
        if (!isNonNegativeFinite(d.stockBuybackAmount)) {
            return 'Invalid budget: stockBuybackAmount must be a non-negative number';
        }
        stockBuybackAmount = d.stockBuybackAmount;
    }

    let rdSafetyShare = previous.rdSafetyShare;
    if (d.rdSafetyShare !== undefined) {
        if (!isPercent0to100(d.rdSafetyShare)) {
            return 'Invalid budget: rdSafetyShare must be a number between 0 and 100';
        }
        rdSafetyShare = d.rdSafetyShare;
    }

    return {
        rdPercent,
        marketingPercent,
        engineeringPercent,
        manufacturingPercent,
        aiPayrollPercent,
        hiringPlan: hiring,
        investmentOrders: orders,
        stockBuybackAmount,
        rdSafetyShare
    };
}
