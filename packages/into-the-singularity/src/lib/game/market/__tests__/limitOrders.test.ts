import { describe, it, expect } from 'vitest';
import type { Company, InvestmentOrder, MacroState } from '#lib/game/types.js';
import { shouldExecuteLimitOrder } from '../investments/limitOrders';
import { BTC_AVAILABLE_SUPPLY } from '#lib/game/constants/gameConstants.js';

function macro(prices: Partial<MacroState['assetPrices']> = {}): MacroState {
    return {
        btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
        monetaryStandard: 'fiat',
        assetPrices: {
            stockIndex: 100,
            bondIndex: 100,
            gold: 2000,
            bitcoin: 50_000,
            realEstate: 300_000,
            ...prices
        }
    } as MacroState;
}

describe('shouldExecuteLimitOrder', () => {
    it('returns false when limitPrice is missing', () => {
        const order: InvestmentOrder = { asset: 'gold', type: 'limit', side: 'buy', amount: 1000 };
        expect(shouldExecuteLimitOrder(order, macro(), new Map())).toBe(false);
    });

    it('returns false when quote fails', () => {
        const order: InvestmentOrder = {
            asset: { type: 'player_company', playerId: 'missing' },
            type: 'limit',
            side: 'buy',
            amount: 1,
            limitPrice: 100
        };
        expect(shouldExecuteLimitOrder(order, macro(), new Map())).toBe(false);
    });

    it('buy limit executes when market quote is at or below limit', () => {
        const order: InvestmentOrder = {
            asset: 'gold',
            type: 'limit',
            side: 'buy',
            amount: 1,
            limitPrice: 2500
        };
        expect(shouldExecuteLimitOrder(order, macro({ gold: 2000 }), new Map())).toBe(true);
        expect(shouldExecuteLimitOrder(order, macro({ gold: 2500 }), new Map())).toBe(true);
    });

    it('buy limit does not execute when quote is above limit', () => {
        const order: InvestmentOrder = {
            asset: 'gold',
            type: 'limit',
            side: 'buy',
            amount: 1,
            limitPrice: 1500
        };
        expect(shouldExecuteLimitOrder(order, macro({ gold: 2000 }), new Map())).toBe(false);
    });

    it('sell limit executes when market quote is at or above limit', () => {
        const order: InvestmentOrder = {
            asset: 'gold',
            type: 'limit',
            side: 'sell',
            amount: 1,
            limitPrice: 1500
        };
        expect(shouldExecuteLimitOrder(order, macro({ gold: 2000 }), new Map())).toBe(true);
        expect(shouldExecuteLimitOrder(order, macro({ gold: 1500 }), new Map())).toBe(true);
    });

    it('sell limit does not execute when quote is below limit', () => {
        const order: InvestmentOrder = {
            asset: 'gold',
            type: 'limit',
            side: 'sell',
            amount: 1,
            limitPrice: 3000
        };
        expect(shouldExecuteLimitOrder(order, macro({ gold: 2000 }), new Map())).toBe(false);
    });
});
