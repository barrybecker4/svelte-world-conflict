import { describe, it, expect } from 'vitest';
import { allocableBtcSupply, sumPortfolioBitcoinBtc, assertPortfolioBitcoinUnits } from '../portfolioBitcoinInvariant';
import { minimalCompany } from '../../ai/__tests__/aiTestHelpers';
import { BTC_AVAILABLE_SUPPLY, EXTERNAL_BTC_HOLDING_FRACTION } from '../../constants/gameConstants';
import { createEmptyPortfolio } from '../../market/investments';

describe('allocableBtcSupply', () => {
    it('returns scaled supply from btcCirculatingSupply', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const expected = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        expect(allocableBtcSupply({ btcCirculatingSupply: supply })).toBe(expected);
    });

    it('returns null when explicit circulating supply is non-positive', () => {
        expect(allocableBtcSupply({ btcCirculatingSupply: 0 })).toBeNull();
        expect(allocableBtcSupply({ btcCirculatingSupply: -1 })).toBeNull();
    });

    it('uses default circulating supply when field omitted', () => {
        const expected = BTC_AVAILABLE_SUPPLY * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        expect(allocableBtcSupply({})).toBe(expected);
    });
});

describe('sumPortfolioBitcoinBtc', () => {
    it('sums positive finite portfolio.bitcoin across companies', () => {
        const c1 = minimalCompany({ id: 'a' });
        const c2 = minimalCompany({ id: 'b' });
        c1.portfolio = { ...c1.portfolio, bitcoin: 2 };
        c2.portfolio = { ...c2.portfolio, bitcoin: 3 };
        expect(
            sumPortfolioBitcoinBtc(
                new Map([
                    ['a', c1],
                    ['b', c2]
                ])
            )
        ).toBe(5);
    });

    it('ignores non-finite and non-positive values', () => {
        const c = minimalCompany({ id: 'a' });
        c.portfolio = { ...c.portfolio, bitcoin: NaN as unknown as number };
        expect(sumPortfolioBitcoinBtc(new Map([['a', c]]))).toBe(0);
    });

    it('excludes supply-reserved BTC from totals', () => {
        const c = minimalCompany({ id: 'a', portfolio: { ...createEmptyPortfolio(), bitcoin: 100 } });
        c.portfolioBtcExcludedFromInGameSupply = 100;
        expect(sumPortfolioBitcoinBtc(new Map([['a', c]]))).toBe(0);
    });
});

describe('assertPortfolioBitcoinUnits', () => {
    it('throws when bitcoin standard and total exceeds allocable supply', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const displaySupply = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const c = minimalCompany({ id: 'c1' });
        c.portfolio = { ...c.portfolio, bitcoin: displaySupply + 1 };
        expect(() =>
            assertPortfolioBitcoinUnits(new Map([['c1', c]]), {
                monetaryStandard: 'bitcoin',
                btcCirculatingSupply: supply
            })
        ).toThrow(/exceeds allocable supply/);
    });

    it('no-ops when not on bitcoin standard', () => {
        const c = minimalCompany({ id: 'c1' });
        c.portfolio = { ...c.portfolio, bitcoin: 1e15 };
        expect(() => assertPortfolioBitcoinUnits(new Map([['c1', c]]), { monetaryStandard: 'fiat' })).not.toThrow();
    });
});
