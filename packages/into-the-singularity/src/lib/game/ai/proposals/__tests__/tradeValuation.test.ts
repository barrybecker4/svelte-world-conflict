import { describe, it, expect } from 'vitest';
import { getTradeItemValue, getTradeItemsValue, isTradeFairForRecipient } from '../tradeValuation';
import { minimalCompany, minimalGameState } from '../../__tests__/aiTestHelpers';
import type { TradeItem } from '#lib/game/types.js';

function stateWithCompanies(...companies: ReturnType<typeof minimalCompany>[]) {
    const s = minimalGameState();
    for (const c of companies) s.companies.set(c.id, c);
    return s;
}

describe('getTradeItemValue', () => {
    const macroFiat = minimalGameState().macro;
    const companies = new Map<string, ReturnType<typeof minimalCompany>>();

    it('returns cash amount for cash type', () => {
        const item: TradeItem = { type: 'cash', amount: 1_000 };
        expect(getTradeItemValue(item, macroFiat, companies)).toBe(1_000);
    });

    it('returns null for non-positive amount', () => {
        const item: TradeItem = { type: 'cash', amount: 0 };
        expect(getTradeItemValue(item, macroFiat, companies)).toBeNull();
    });

    it('under fiat, values bitcoin as amount times btc price', () => {
        const item: TradeItem = { type: 'bitcoin', amount: 2 };
        const macro = {
            ...macroFiat,
            monetaryStandard: 'fiat' as const,
            assetPrices: { ...macroFiat.assetPrices, bitcoin: 40_000 }
        };
        expect(getTradeItemValue(item, macro, companies)).toBe(80_000);
    });

    it('under bitcoin standard, bitcoin nominal equals cash equivalent', () => {
        const item: TradeItem = { type: 'bitcoin', amount: 3 };
        const macro = { ...macroFiat, monetaryStandard: 'bitcoin' as const };
        expect(getTradeItemValue(item, macro, companies)).toBe(3);
    });

    it('values shares using target share price', () => {
        const target = minimalCompany({ id: 't1', sharePrice: 12 });
        const m = new Map([[target.id, target]]);
        const item: TradeItem = { type: 'shares', amount: 5, playerId: 't1' };
        expect(getTradeItemValue(item, macroFiat, m)).toBe(60);
    });

    it('returns null for shares when company missing', () => {
        const item: TradeItem = { type: 'shares', amount: 5, playerId: 'missing' };
        expect(getTradeItemValue(item, macroFiat, new Map())).toBeNull();
    });

    it('returns null for asset type', () => {
        const item: TradeItem = { type: 'asset', amount: 1, assetName: 'x' };
        expect(getTradeItemValue(item, macroFiat, companies)).toBeNull();
    });
});

describe('getTradeItemsValue', () => {
    it('returns 0 for empty list', () => {
        const state = minimalGameState();
        expect(getTradeItemsValue([], state.macro, state.companies)).toBe(0);
    });

    it('sums multiple items', () => {
        const state = minimalGameState();
        const items: TradeItem[] = [
            { type: 'cash', amount: 100 },
            { type: 'cash', amount: 50 }
        ];
        expect(getTradeItemsValue(items, state.macro, state.companies)).toBe(150);
    });

    it('returns null when any item is unpriced', () => {
        const state = minimalGameState();
        const items: TradeItem[] = [
            { type: 'cash', amount: 100 },
            { type: 'asset', amount: 1 }
        ];
        expect(getTradeItemsValue(items, state.macro, state.companies)).toBeNull();
    });
});

describe('isTradeFairForRecipient', () => {
    it('is fair when offered value meets threshold times requested value', () => {
        const state = stateWithCompanies();
        const offering: TradeItem[] = [{ type: 'cash', amount: 100 }];
        const requesting: TradeItem[] = [{ type: 'cash', amount: 50 }];
        expect(isTradeFairForRecipient(offering, requesting, state, 2)).toBe(true);
    });

    it('is not fair when offered value below threshold', () => {
        const state = stateWithCompanies();
        const offering: TradeItem[] = [{ type: 'cash', amount: 99 }];
        const requesting: TradeItem[] = [{ type: 'cash', amount: 50 }];
        expect(isTradeFairForRecipient(offering, requesting, state, 2)).toBe(false);
    });

    it('returns false when side has unpriced items', () => {
        const state = stateWithCompanies();
        const offering: TradeItem[] = [{ type: 'asset', amount: 1 }];
        const requesting: TradeItem[] = [{ type: 'cash', amount: 10 }];
        expect(isTradeFairForRecipient(offering, requesting, state, 1)).toBe(false);
    });
});
