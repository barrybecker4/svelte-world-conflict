import { describe, it, expect } from 'vitest';
import type { Company, MacroState } from '#lib/game/types.js';
import { computeNextBtcBuySlice } from '../investments/btcMarketBuySlice';
import { BTC_AVAILABLE_SUPPLY, EXTERNAL_BTC_HOLDING_FRACTION } from '#lib/game/constants/gameConstants.js';

function makeMacro(): MacroState {
    const supply = BTC_AVAILABLE_SUPPLY;
    const maxGameHoldings = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
    return {
        btcCirculatingSupply: supply,
        btcMaxGameHoldings: maxGameHoldings,
        monetaryStandard: 'fiat',
        assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 300_000 }
    } as unknown as MacroState;
}

describe('computeNextBtcBuySlice', () => {
    it('returns null when remaining budget is zero', () => {
        const macro = makeMacro();
        const companies = new Map<string, Company>();
        expect(
            computeNextBtcBuySlice({
                remainingBudget: 0,
                basePriceSlice: 50_000,
                macro,
                companies
            })
        ).toBeNull();
    });

    it('produces a single-unit slice at remainingBudget price when fractional quantity', () => {
        const macro = makeMacro();
        const companies = new Map<string, Company>();
        const remaining = 100;
        const slice = computeNextBtcBuySlice({
            remainingBudget: remaining,
            basePriceSlice: 50_000,
            macro,
            companies
        });
        expect(slice).not.toBeNull();
        expect(slice!.quantity).toBe(1);
        expect(slice!.price).toBe(remaining);
        expect(slice!.cost).toBe(remaining);
    });
});
