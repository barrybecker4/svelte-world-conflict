import { describe, expect, it } from 'vitest';
import type { Company } from '$lib/game/types';
import { processWeeklyLoans } from '../weekly/weeklyLoans';

function baseCompany(overrides: Partial<Company> = {}): Company {
    return {
        id: 'c1',
        name: 'Co',
        cash: 1000,
        creditLine: 500,
        creditUsed: 0,
        totalDebt: 0,
        weeklyBudget: {
            loanRequest: 0,
            loanRepayment: 0,
            rdPercent: 0,
            marketingPercent: 0,
            engineeringPercent: 0,
            manufacturingPercent: 0,
            investmentOrders: [],
            aiPayrollPercent: 0
        },
        ...overrides
    } as unknown as Company;
}

describe('processWeeklyLoans', () => {
    it('adds cash and debt on loan request within credit', () => {
        const c = baseCompany();
        c.weeklyBudget.loanRequest = 200;
        processWeeklyLoans(c);
        expect(c.cash).toBe(1200);
        expect(c.creditUsed).toBe(200);
        expect(c.totalDebt).toBe(200);
        expect(c.weeklyBudget.loanRequest).toBe(0);
    });

    it('initializes totalDebt when undefined on borrow', () => {
        const c = baseCompany({ totalDebt: undefined as unknown as number });
        c.weeklyBudget.loanRequest = 100;
        processWeeklyLoans(c);
        expect(c.totalDebt).toBe(100);
    });

    it('repays debt up to cash and debt', () => {
        const c = baseCompany({ cash: 50, totalDebt: 200, creditUsed: 200 });
        c.weeklyBudget.loanRepayment = 1000;
        processWeeklyLoans(c);
        expect(c.cash).toBe(0);
        expect(c.totalDebt).toBe(150);
        expect(c.creditUsed).toBe(150);
        expect(c.weeklyBudget.loanRepayment).toBe(0);
    });

    it('handles repayment when totalDebt is undefined', () => {
        const c = baseCompany({ cash: 100, totalDebt: undefined as unknown as number, creditUsed: 0 });
        c.weeklyBudget.loanRepayment = 50;
        processWeeklyLoans(c);
        expect(c.cash).toBe(100);
        expect(c.weeklyBudget.loanRepayment).toBe(0);
    });
});
