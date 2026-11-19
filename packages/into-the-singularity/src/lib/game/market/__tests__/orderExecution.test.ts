import { describe, it, expect } from 'vitest';
import type { Company, InvestmentOrder, Portfolio } from '#lib/game/types.js';
import { executeBuy, executeSell } from '../investments/orderExecution';
import { createEmptyPortfolio } from '../investments/portfolio';

function companyWithPortfolio(portfolio: Portfolio, cash: number): Company {
    return {
        id: 'c1',
        cash,
        portfolio
    } as Company;
}

describe('orderExecution', () => {
    it('executeBuy debits full cost when quantity * price matches cash', () => {
        const portfolio = createEmptyPortfolio();
        const company = companyWithPortfolio(portfolio, 1000);
        const order: InvestmentOrder = { asset: 'gold', type: 'market', side: 'buy', amount: 1000 };
        const result = executeBuy(company, order, 100, 10, portfolio);
        expect(result).toEqual({});
        expect(company.cash).toBe(0);
        expect(portfolio.gold).toBe(10);
    });

    it('executeBuy fails fast when quantity * price exceeds cash', () => {
        const portfolio = createEmptyPortfolio();
        const company = companyWithPortfolio(portfolio, 100);
        const order: InvestmentOrder = { asset: 'gold', type: 'market', side: 'buy', amount: 10_000 };
        const result = executeBuy(company, order, 100, 10, portfolio);
        expect('error' in result && result.error).toBe('Insufficient cash');
        expect('reason' in result && result.reason).toBe('insufficient_cash');
        expect(company.cash).toBe(100);
        expect(portfolio.gold).toBe(0);
    });

    it('executeSell credits cash and reduces holdings', () => {
        const portfolio = createEmptyPortfolio();
        portfolio.gold = 5;
        const company = companyWithPortfolio(portfolio, 0);
        const order: InvestmentOrder = { asset: 'gold', type: 'market', side: 'sell', amount: 2 };
        const result = executeSell(company, order, 1000, 2, portfolio);
        expect(result).toEqual({});
        expect(portfolio.gold).toBe(3);
        expect(company.cash).toBe(2000);
    });

    it('executeSell rejects when holdings are insufficient', () => {
        const portfolio = createEmptyPortfolio();
        portfolio.bitcoin = 1;
        const company = companyWithPortfolio(portfolio, 0);
        const order: InvestmentOrder = { asset: 'bitcoin', type: 'market', side: 'sell', amount: 2 };
        const result = executeSell(company, order, 50_000, 2, portfolio);
        expect('error' in result && result.error).toContain('Insufficient');
        expect('reason' in result && result.reason).toBe('insufficient_holdings');
        expect(portfolio.bitcoin).toBe(1);
    });
});
