import { describe, it, expect } from 'vitest';
import type { Company, MacroState } from '#lib/game/types.js';
import { resolveTradableQuote } from '../investments/quotes';
import { BTC_AVAILABLE_SUPPLY } from '#lib/game/constants/gameConstants.js';

function macroWithPrices(overrides: Partial<MacroState['assetPrices']> = {}): MacroState {
    return {
        btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
        monetaryStandard: 'fiat',
        assetPrices: {
            stockIndex: 100,
            bondIndex: 100,
            gold: 2000,
            bitcoin: 50_000,
            realEstate: 300_000,
            ...overrides
        }
    } as MacroState;
}

describe('resolveTradableQuote', () => {
    it('returns price for string tradable asset', () => {
        const macro = macroWithPrices();
        const companies = new Map<string, Company>();
        const q = resolveTradableQuote('gold', macro, companies);
        expect(q).toEqual({ price: 2000 });
    });

    it('returns error when string asset price is zero', () => {
        const macro = macroWithPrices({ gold: 0 });
        const companies = new Map<string, Company>();
        const q = resolveTradableQuote('gold', macro, companies);
        expect(q).toMatchObject({
            price: 0,
            reason: 'asset_price_unavailable',
            error: expect.stringMatching(/Invalid asset price/)
        });
    });

    it('returns error when target company is missing', () => {
        const macro = macroWithPrices();
        const companies = new Map<string, Company>();
        const q = resolveTradableQuote({ type: 'player_company', playerId: 'nobody' }, macro, companies);
        expect(q).toMatchObject({
            price: 0,
            error: 'Target company not found',
            reason: 'target_not_found'
        });
    });

    it('returns error when target company is not active', () => {
        const macro = macroWithPrices();
        const target = {
            id: 't1',
            founderId: 'p2',
            sharePrice: 10,
            status: 'bankrupt'
        } as Company;
        const companies = new Map<string, Company>([[target.id, target]]);
        const q = resolveTradableQuote({ type: 'player_company', playerId: 'p2' }, macro, companies);
        expect(q).toMatchObject({
            price: 0,
            error: 'Cannot trade stake in an acquired or bankrupt company',
            reason: 'target_inactive'
        });
    });

    it('returns share price for active player_company', () => {
        const macro = macroWithPrices();
        const target = {
            id: 't1',
            founderId: 'p2',
            sharePrice: 42,
            status: 'active'
        } as Company;
        const companies = new Map<string, Company>([[target.id, target]]);
        const q = resolveTradableQuote({ type: 'player_company', playerId: 'p2' }, macro, companies);
        expect(q).toEqual({ price: 42 });
    });
});
