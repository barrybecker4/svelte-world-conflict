import type { Company, MacroState } from '$lib/game/types';
import { WEEKS_PER_YEAR } from '$lib/game/constants/gameConstants';

export const LOAN_TERM_MIN_YEARS = 1;
export const LOAN_TERM_MAX_YEARS = 15;

const RATE_FLOOR = 0.001;
const RATE_CAP = 0.28;

/**
 * Weekly payment (PMT) for an amortizing loan with weekly compounding periods.
 */
export function computeWeeklyPayment(principal: number, annualRate: number, termYears: number): number {
    const n = Math.round(termYears * WEEKS_PER_YEAR);
    if (principal <= 0 || n <= 0) return 0;
    const r = annualRate / WEEKS_PER_YEAR;
    if (r < 1e-15) return principal / n;
    const pow = Math.pow(1 + r, n);
    return (principal * r * pow) / (pow - 1);
}

/**
 * Nominal annual rate: macro benchmark plus term premium and credit-risk spread.
 */
export function computeLoanAnnualRate(
    macro: MacroState,
    company: Company,
    _principal: number,
    termYears: number
): number {
    const base = macro.interestRate;
    const termPremium = 0.0008 * (termYears - LOAN_TERM_MIN_YEARS);
    const creditLine = company.creditLine ?? 0;
    const creditUtil = creditLine > 0 ? (company.creditUsed ?? 0) / creditLine : 0;
    const debtToVal = company.valuation > 0 ? (company.totalDebt ?? 0) / company.valuation : 0;
    const riskSpread = 0.01 * creditUtil + 0.015 * Math.min(1, debtToVal / 0.5);
    const baseSpread = 0.015;
    return Math.min(RATE_CAP, Math.max(RATE_FLOOR, base + baseSpread + termPremium + riskSpread));
}

export interface ComputedLoanTerms {
    annualRate: number;
    weeklyPayment: number;
    termYears: number;
    weeksTotal: number;
}

export function computeLoanTerms(
    company: Company,
    macro: MacroState,
    principal: number,
    termYears: number
): ComputedLoanTerms {
    const clampedYears = Math.min(
        LOAN_TERM_MAX_YEARS,
        Math.max(LOAN_TERM_MIN_YEARS, Math.round(termYears))
    );
    const annualRate = computeLoanAnnualRate(macro, company, principal, clampedYears);
    const weeklyPayment = computeWeeklyPayment(principal, annualRate, clampedYears);
    return {
        annualRate,
        weeklyPayment,
        termYears: clampedYears,
        weeksTotal: clampedYears * WEEKS_PER_YEAR
    };
}
