import type { Company } from '$lib/game/types';

/**
 * Process weekly loan requests and repayments from budget fields.
 */
export function processWeeklyLoans(company: Company): void {
    if (company.weeklyBudget.loanRequest > 0) {
        const availableCredit = company.creditLine - (company.creditUsed ?? 0);
        const loanAmount = Math.min(company.weeklyBudget.loanRequest, availableCredit);
        if (loanAmount > 0) {
            company.cash += loanAmount;
            company.creditUsed = (company.creditUsed ?? 0) + loanAmount;
            company.totalDebt = (company.totalDebt ?? 0) + loanAmount;
        }
        company.weeklyBudget.loanRequest = 0;
    }

    if (company.weeklyBudget.loanRepayment > 0) {
        const debt = company.totalDebt ?? 0;
        const repayment = Math.min(company.weeklyBudget.loanRepayment, debt, company.cash);
        company.cash -= repayment;
        company.totalDebt = Math.max(0, debt - repayment);
        company.creditUsed = Math.max(0, (company.creditUsed ?? 0) - repayment);
        company.weeklyBudget.loanRepayment = 0;
    }
}
