import { v4 as uuidv4 } from 'uuid';
import type { Company, CompanyLoan, MacroState } from '$lib/game/types';
import {
    computeLoanTerms,
    LOAN_TERM_MAX_YEARS,
    LOAN_TERM_MIN_YEARS,
    type ComputedLoanTerms
} from './companyLoanMath';

export function ensureActiveLoansArray(company: Company): CompanyLoan[] {
    if (!Array.isArray(company.activeLoans)) {
        company.activeLoans = [];
    }
    return company.activeLoans;
}

/** totalDebt and creditUsed mirror sum of outstanding principal. */
export function syncDebtAndCreditFromLoans(company: Company): void {
    const loans = company.activeLoans ?? [];
    let sum = 0;
    for (const L of loans) {
        sum += Math.max(0, L.principalRemaining);
    }
    company.totalDebt = sum;
    company.creditUsed = sum;
}

/**
 * When credit line shrinks, reduce outstanding principal on loans (newest first) until within limit.
 */
export function trimActiveLoansToCreditLine(company: Company): void {
    const line = company.creditLine ?? 0;
    let used = company.creditUsed ?? 0;
    if (used <= line) return;

    const loans = ensureActiveLoansArray(company);
    if (loans.length === 0) {
        const excess = used - line;
        company.totalDebt = Math.max(0, (company.totalDebt ?? 0) - excess);
        company.creditUsed = line;
        return;
    }

    let excess = used - line;

    for (let i = loans.length - 1; i >= 0 && excess > 1e-9; i--) {
        const L = loans[i];
        const cut = Math.min(L.principalRemaining, excess);
        L.principalRemaining -= cut;
        excess -= cut;
        if (L.principalRemaining <= 1e-9) {
            loans.splice(i, 1);
        }
    }

    syncDebtAndCreditFromLoans(company);
}

export function getAvailableCredit(company: Company): number {
    return Math.max(0, (company.creditLine ?? 0) - (company.creditUsed ?? 0));
}

export function validateLoanTermYears(termYears: unknown): termYears is number {
    if (typeof termYears !== 'number' || !Number.isFinite(termYears)) return false;
    const y = Math.round(termYears);
    return y >= LOAN_TERM_MIN_YEARS && y <= LOAN_TERM_MAX_YEARS;
}

export function buildCompanyLoanFromTerms(
    principal: number,
    terms: ComputedLoanTerms
): CompanyLoan {
    return {
        id: uuidv4(),
        principalRemaining: principal,
        originalPrincipal: principal,
        annualRate: terms.annualRate,
        weeklyPayment: terms.weeklyPayment,
        weeksRemaining: terms.weeksTotal,
        termYears: terms.termYears
    };
}

/** Returns error message or null on success. */
export function originateLoan(
    company: Company,
    macro: MacroState,
    principal: number,
    termYears: number
): string | null {
    if (company.status !== 'active') return 'Company is not active';
    if (typeof principal !== 'number' || !Number.isFinite(principal) || principal <= 0) {
        return 'Invalid loan amount';
    }
    if (!validateLoanTermYears(termYears)) return 'Invalid loan term (1–15 years)';

    const available = getAvailableCredit(company);
    if (principal > available) return 'Exceeds available credit';

    const terms = computeLoanTerms(company, macro, principal, termYears);
    const loan = buildCompanyLoanFromTerms(principal, terms);
    ensureActiveLoansArray(company).push(loan);
    company.cash += principal;
    syncDebtAndCreditFromLoans(company);
    return null;
}

/** Returns error message or null on success. */
export function payoffLoanById(company: Company, loanId: string): string | null {
    if (company.status !== 'active') return 'Company is not active';
    const loans = ensureActiveLoansArray(company);
    const idx = loans.findIndex((L) => L.id === loanId);
    if (idx < 0) return 'Loan not found';
    const loan = loans[idx];
    const due = loan.principalRemaining;
    if (due <= 0) {
        loans.splice(idx, 1);
        syncDebtAndCreditFromLoans(company);
        return null;
    }
    if (company.cash < due) return 'Insufficient cash to pay off this loan';
    company.cash -= due;
    loans.splice(idx, 1);
    syncDebtAndCreditFromLoans(company);
    return null;
}

/**
 * Apply one week of amortization (principal/interest split). Cash is not moved here —
 * daily costs already smooth weeklyPayment over the week via debtService.
 */
export function applyWeeklyLoanAmortization(company: Company): void {
    const loans = company.activeLoans;
    if (!loans?.length) return;

    const EPS = 1e-9;
    for (let i = loans.length - 1; i >= 0; i--) {
        const loan = loans[i];
        const P = loan.principalRemaining;
        if (P <= EPS) {
            loans.splice(i, 1);
            continue;
        }

        const weeklyRate = loan.annualRate / 52;
        const interest = P * weeklyRate;
        let principalPay = loan.weeklyPayment - interest;
        if (principalPay < 0) principalPay = 0;
        if (principalPay > P) principalPay = P;

        loan.principalRemaining = P - principalPay;
        loan.weeksRemaining = Math.max(0, loan.weeksRemaining - 1);

        if (loan.principalRemaining <= EPS || loan.weeksRemaining === 0) {
            loans.splice(i, 1);
        }
    }

    syncDebtAndCreditFromLoans(company);
}
