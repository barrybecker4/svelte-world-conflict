import { describe, it, expect } from 'vitest';
import type { Company, MacroState } from '#lib/game/types.js';
import { createEmptyPortfolio, calculatePortfolioValue } from '../investments/portfolio';
import { BTC_AVAILABLE_SUPPLY } from '#lib/game/constants/gameConstants.js';

describe('portfolio', () => {
    it('createEmptyPortfolio zeroes all slots and player_companies', () => {
        const p = createEmptyPortfolio();
        expect(p.stock_index).toBe(0);
        expect(p.bond_index).toBe(0);
        expect(p.gold).toBe(0);
        expect(p.bitcoin).toBe(0);
        expect(p.real_estate).toBe(0);
        expect(p.player_companies.size).toBe(0);
    });

    it('calculatePortfolioValue sums tradable holdings at listed prices under fiat', () => {
        const portfolio = createEmptyPortfolio();
        portfolio.gold = 2;
        portfolio.stock_index = 10;
        const macro = {
            btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
            monetaryStandard: 'fiat',
            assetPrices: { stockIndex: 100, bondIndex: 50, gold: 2000, bitcoin: 1, realEstate: 300_000 }
        } as MacroState;
        const value = calculatePortfolioValue(portfolio, macro, new Map());
        expect(value).toBe(10 * 100 + 2 * 2000);
    });
});
