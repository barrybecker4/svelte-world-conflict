import { describe, it, expect } from 'vitest';
import type { GameState, MacroState } from '#lib/game/types.js';
import { minimalCompany, minimalGameState } from '#lib/game/ai/__tests__/aiTestHelpers.js';
import { createEmptyPortfolio } from '#lib/game/market/investments.js';
import {
    clampBitcoinStandardPortfolioNotional,
    ensureBitcoinStandardFinancialSanity,
    ensureBitcoinStandardPortfolioSanity
} from '../bitcoinStandardSanity';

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

describe('clampBitcoinStandardPortfolioNotional', () => {
    it('scales down absurd index holdings so net worth stays within cap multiple of supply', () => {
        const portfolio = createEmptyPortfolio();
        portfolio.stock_index = 1e18;
        const holder = minimalCompany({
            id: 'holder',
            status: 'active',
            cash: 100,
            valuation: 20,
            totalDebt: 0,
            portfolio
        });
        const macro = {
            ...minimalGameState().macro,
            monetaryStandard: 'bitcoin',
            btcCirculatingSupply: 2_000_000,
            assetPrices: {
                stockIndex: 0.002,
                bondIndex: 0.0001,
                gold: 0.00001,
                bitcoin: 50_000,
                realEstate: 0.00001
            }
        } as unknown as MacroState;
        const state = minimalGameState({
            macro,
            companies: new Map([['holder', holder]])
        }) as unknown as GameState;

        clampBitcoinStandardPortfolioNotional(state);

        const pv = holder.portfolio.stock_index * (macro.assetPrices as { stockIndex: number }).stockIndex;
        const cap = 2_000_000 * 5;
        expect(pv).toBeLessThanOrEqual(cap * 1.001);
        expect(holder.netWorth).toBeLessThan(cap * 1.001);
    });
});

describe('ensureBitcoinStandardFinancialSanity net worth ceiling', () => {
    it('rescales corrupt USD-scale share stakes and caps total net worth', () => {
        const portfolio = createEmptyPortfolio();
        portfolio.player_companies.set('rival-founder', 1_000_000);
        const holder = minimalCompany({
            id: 'holder',
            status: 'active',
            cash: 50_000_000,
            valuation: 50_000_000,
            totalDebt: 0,
            portfolio,
            netWorth: 2.513e28
        });
        const rival = minimalCompany({
            id: 'rival',
            founderId: 'rival-founder',
            status: 'active',
            valuation: 1_000,
            sharesOutstanding: 1_000,
            sharePrice: 2.513e22,
            cash: 0,
            totalDebt: 0
        });
        const macro = {
            ...minimalGameState().macro,
            monetaryStandard: 'bitcoin',
            btcCirculatingSupply: 18_300_000,
            assetPrices: {
                stockIndex: 0.002,
                bondIndex: 0.0001,
                gold: 0.00001,
                bitcoin: 50_000,
                realEstate: 0.00001
            }
        } as unknown as MacroState;
        const state = minimalGameState({
            macro,
            companies: new Map([
                ['holder', holder],
                ['rival', rival]
            ])
        }) as unknown as GameState;

        ensureBitcoinStandardFinancialSanity(state);

        const maxNetWorth = 18_300_000 * 7;
        expect(holder.netWorth).toBeLessThanOrEqual(maxNetWorth * 1.001);
        expect(rival.sharePrice).toBeLessThanOrEqual(18_300_000);
        expect(holder.cash).toBeLessThanOrEqual(18_300_000 * 0.1 * 1.001);
    });
});
