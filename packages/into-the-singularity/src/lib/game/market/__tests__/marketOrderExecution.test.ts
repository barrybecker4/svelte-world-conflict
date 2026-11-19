import { describe, it, expect } from 'vitest';
import type { Company, MacroState, InvestmentOrder } from '#lib/game/types.js';
import { executeMarketOrder } from '../investments/marketOrderExecution';
import { createEmptyPortfolio } from '../investments/portfolio';
import { BTC_AVAILABLE_SUPPLY } from '#lib/game/constants/gameConstants.js';

describe('marketOrderExecution', () => {
    it('executeMarketOrder fills non-btc market buy using quoted price', () => {
        const portfolio = createEmptyPortfolio();
        const company = {
            id: 'c1',
            cash: 50_000,
            portfolio
        } as Company;
        const macro = {
            btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 300_000 }
        } as MacroState;
        const companies = new Map<string, Company>([[company.id, company]]);
        const order: InvestmentOrder = { asset: 'gold', type: 'market', side: 'buy', amount: 10_000 };
        const result = executeMarketOrder(company, order, macro, companies);
        expect(result.success).toBe(true);
        expect(portfolio.gold).toBeGreaterThan(0);
        expect(company.cash).toBeLessThan(50_000);
    });

    it('initializes portfolio when missing before filling order', () => {
        const company = {
            id: 'c1',
            cash: 50_000
        } as Company;
        expect(company.portfolio).toBeUndefined();
        const macro = {
            btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 300_000 }
        } as MacroState;
        const companies = new Map<string, Company>([[company.id, company]]);
        const order: InvestmentOrder = { asset: 'gold', type: 'market', side: 'buy', amount: 10_000 };
        const result = executeMarketOrder(company, order, macro, companies);
        expect(result.success).toBe(true);
        expect(company.portfolio).toBeDefined();
        expect(company.portfolio!.gold).toBeGreaterThan(0);
    });
});
