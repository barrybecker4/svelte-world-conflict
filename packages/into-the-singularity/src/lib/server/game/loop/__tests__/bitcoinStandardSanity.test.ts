import { describe, it, expect } from 'vitest';
import type { GameState, MacroState } from '$lib/game/types';
import { minimalCompany, minimalGameState } from '$lib/game/ai/__tests__/aiTestHelpers';
import { createEmptyPortfolio } from '$lib/game/market/investments';
import { ensureBitcoinStandardPortfolioSanity } from '../bitcoinStandardSanity';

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
