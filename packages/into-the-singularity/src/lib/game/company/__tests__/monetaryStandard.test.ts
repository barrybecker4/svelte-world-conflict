import { describe, expect, it } from 'vitest';
import {
    applyMonetaryStandardToDollarAmount,
    getSimulatedGameYear,
    resolveBtcPerDollar
} from '$lib/game/company/monetary/monetaryStandard';
import { makeMacro } from '$lib/game/company/testUtils/factories';

describe('monetaryStandard helpers', () => {
    it('derives simulated game year from yearsElapsed', () => {
        expect(getSimulatedGameYear(makeMacro({ yearsElapsed: 0 }))).toBe(2024);
        expect(getSimulatedGameYear(makeMacro({ yearsElapsed: 11 }))).toBe(2035);
    });

    it('prefers transition BTC conversion rate when available', () => {
        const macro = makeMacro({
            monetaryStandard: 'bitcoin',
            btcPerDollarAtTransition: 0.00002,
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 1_000, realEstate: 300000 }
        });

        expect(resolveBtcPerDollar(macro)).toBe(0.00002);
    });

    it('falls back to current bitcoin price when transition rate is missing', () => {
        const macro = makeMacro({
            monetaryStandard: 'bitcoin',
            btcPerDollarAtTransition: 0,
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 300000 }
        });

        expect(resolveBtcPerDollar(macro)).toBeCloseTo(1 / 50_000, 12);
    });

    it('applies inflation under fiat and deflation-adjusted BTC conversion under bitcoin', () => {
        const fiat = makeMacro({ monetaryStandard: 'fiat', cumulativeInflation: 0.25 });
        const bitcoin = makeMacro({
            monetaryStandard: 'bitcoin',
            btcPerDollarAtTransition: 0.00002,
            btcDeflationRate: 0.1,
            yearsOnBtcStandard: 2
        });

        expect(applyMonetaryStandardToDollarAmount(100, fiat)).toBe(125);
        expect(applyMonetaryStandardToDollarAmount(100, bitcoin)).toBeCloseTo(
            100 * 0.00002 * Math.pow(0.9, 2),
            12
        );
    });
});
