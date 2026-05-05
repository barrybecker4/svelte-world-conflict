import { describe, it, expect } from 'vitest';
import type { GameState, MacroState } from '$lib/game/types';
import { minimalCompany, minimalGameState } from '$lib/game/ai/__tests__/aiTestHelpers';
import { createEmptyPortfolio } from '$lib/game/market/investments';
import { ensureBitcoinStandardFinancialSanity, ensureBitcoinStandardPortfolioSanity } from '../bitcoinStandardSanity';

describe('ensureBitcoinStandardPortfolioSanity', () => {
    it('migrates residual portfolio bitcoin into cash instead of deleting value', () => {
        const portfolio = createEmptyPortfolio();
        portfolio.bitcoin = 843_350;
        const company = minimalCompany({
            id: 'strategy',
            cash: 3,
            portfolio,
            portfolioBtcExcludedFromInGameSupply: 843_350
        });
        const state = minimalGameState({
            macro: {
                ...minimalGameState().macro,
                monetaryStandard: 'bitcoin'
            } as unknown as MacroState,
            companies: new Map([['strategy', company]])
        }) as unknown as GameState;

        ensureBitcoinStandardPortfolioSanity(state);

        expect(company.portfolio.bitcoin).toBe(0);
        expect(company.cash).toBe(843_353);
        expect(company.portfolioBtcExcludedFromInGameSupply).toBe(0);
    });
});

describe('ensureBitcoinStandardFinancialSanity', () => {
    it('clamps over-cap debt and cash for bankrupt companies and refreshes net worth', () => {
        const state = minimalGameState({
            macro: {
                ...minimalGameState().macro,
                monetaryStandard: 'bitcoin',
                btcCirculatingSupply: 1_000
            } as unknown as MacroState
        }) as unknown as GameState;
        const cap = (state.macro.btcCirculatingSupply ?? 0) * 0.1;
        const bankrupt = minimalCompany({
            id: 'bankrupt-overflow',
            status: 'bankrupt',
            cash: 180,
            totalDebt: 220,
            creditLine: 160,
            creditUsed: 140,
            valuation: 10,
            netWorth: 999
        });
        state.companies = new Map([['bankrupt-overflow', bankrupt]]);

        ensureBitcoinStandardFinancialSanity(state);

        expect(bankrupt.cash).toBeCloseTo(cap, 10);
        expect(bankrupt.totalDebt).toBeCloseTo(cap, 10);
        expect(bankrupt.creditLine).toBeCloseTo(cap, 10);
        expect(bankrupt.creditUsed).toBeCloseTo(cap, 10);
        expect(bankrupt.netWorth).toBe(10);
    });
});
