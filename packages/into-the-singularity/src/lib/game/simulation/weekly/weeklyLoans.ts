import type { Company } from '#lib/game/types.js';
import { applyWeeklyLoanAmortization } from '#lib/game/market/companyLoanLifecycle.js';

/**
 * Apply one week of principal/interest allocation for amortizing loans.
 * Cash impact is via daily debtService (weekly payment / 7 per loan).
 */
export function processWeeklyLoans(company: Company): void {
    applyWeeklyLoanAmortization(company);
}
