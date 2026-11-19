import { describe, it, expect } from 'vitest';
import type { MacroState } from '#lib/game/types.js';
import { BTC_AVAILABLE_SUPPLY, EXTERNAL_BTC_HOLDING_FRACTION } from '#lib/game/constants/gameConstants.js';
import { getMaxGameBtcHoldings, getCompanyBtcUtilization } from '../btcAllocableSupply';

function macro(overrides: Partial<MacroState> = {}): MacroState {
    return {
        btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
        companyBtcHoldings: 0,
        ...overrides
    } as MacroState;
}

describe('getMaxGameBtcHoldings', () => {
    it('uses circulating supply and external fraction', () => {
        const m = macro({ btcCirculatingSupply: 20_000_000 });
        const expected = 20_000_000 * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        expect(getMaxGameBtcHoldings(m)).toBe(expected);
    });

    it('defaults supply when btcCirculatingSupply is undefined', () => {
        const m = macro({ btcCirculatingSupply: undefined });
        expect(getMaxGameBtcHoldings(m)).toBe(BTC_AVAILABLE_SUPPLY * (1 - EXTERNAL_BTC_HOLDING_FRACTION));
    });
});

describe('getCompanyBtcUtilization', () => {
    it('returns 0 when max holdings is zero', () => {
        const m = macro({ btcCirculatingSupply: 0, companyBtcHoldings: 1_000_000 });
        expect(getCompanyBtcUtilization(m)).toBe(0);
    });

    it('returns holdings / max when max is positive', () => {
        const max = getMaxGameBtcHoldings(macro());
        const m = macro({ companyBtcHoldings: max * 0.25 });
        expect(getCompanyBtcUtilization(m)).toBeCloseTo(0.25, 8);
    });

    it('uses btcSupplyScarcityDenom when set (synced from game loop)', () => {
        const max = getMaxGameBtcHoldings(macro());
        const headroom = 800_000;
        const m = macro({
            companyBtcHoldings: max * 0.25,
            btcSupplyScarcityDenom: max + headroom
        });
        expect(getCompanyBtcUtilization(m)).toBeCloseTo((max * 0.25) / (max + headroom), 8);
    });

    it('treats undefined companyBtcHoldings as 0', () => {
        const m = macro({ companyBtcHoldings: undefined });
        expect(getCompanyBtcUtilization(m)).toBe(0);
    });
});
