import { describe, expect, it } from 'vitest';
import type { AggregatedDataPoint } from '../../macroHistory';
import type { MacroState } from '#lib/game/types.js';
import { DEFAULT_GLOBAL_GDP_USD } from '../../macroConstants';
import {
    buildGlobalGdpChartWithDualAxis,
    currentGlobalGdpValue,
    historyGlobalGdpBtc,
    historyGlobalGdpUsd,
    historyGlobalGdpValue
} from '../globalGdpChartSeries';

function point(date: string, overrides: Partial<AggregatedDataPoint['indicators']> = {}): AggregatedDataPoint {
    return {
        label: 'x',
        date: new Date(date),
        indicators: {
            gdpGrowthRate: 0.02,
            globalGdp: DEFAULT_GLOBAL_GDP_USD,
            inflationRate: 0.02,
            unemploymentRate: 0.05,
            interestRate: 0.04,
            debtToGdp: 1,
            marketSentiment: 0.5,
            bitcoinAdoption: 10,
            fiatConfidence: 80,
            btcDeflationRate: 0,
            aiWorkforcePercentage: 0.1,
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 100, bitcoin: 100_000, realEstate: 100 },
            companySharePrices: {},
            ...overrides
        }
    };
}

describe('currentGlobalGdpValue', () => {
    it('returns null when macro is null', () => {
        expect(currentGlobalGdpValue(null)).toBeNull();
    });

    it('returns global GDP in trillions USD when not on bitcoin standard', () => {
        const macro = {
            monetaryStandard: 'fiat',
            globalGdp: 120_000_000_000_000
        } as MacroState;
        expect(currentGlobalGdpValue(macro)).toBe(120);
    });

    it('returns globalGdpBtc when set on bitcoin standard', () => {
        const macro = {
            monetaryStandard: 'bitcoin',
            globalGdpBtc: 1_500_000,
            globalGdp: 120e12
        } as MacroState;
        expect(currentGlobalGdpValue(macro)).toBe(1_500_000);
    });

    it('falls back to globalGdp / btc price when globalGdpBtc missing', () => {
        const macro = {
            monetaryStandard: 'bitcoin',
            globalGdp: 200_000,
            assetPrices: { bitcoin: 50_000 }
        } as MacroState;
        expect(currentGlobalGdpValue(macro)).toBe(200_000 / 50_000);
    });
});

describe('historyGlobalGdpValue', () => {
    it('uses trillions USD when not bitcoin standard', () => {
        const p = point('2026-01-01', { globalGdp: 90_000_000_000_000 });
        expect(historyGlobalGdpValue(p, false)).toBe(90);
    });

    it('uses globalGdpBtc when present under bitcoin standard', () => {
        const p = point('2026-01-01', { globalGdpBtc: 999 });
        expect(historyGlobalGdpValue(p, true)).toBe(999);
    });

    it('divides globalGdp by bitcoin price when globalGdpBtc absent', () => {
        const p = point('2026-01-01', {
            globalGdp: 500_000,
            assetPrices: { stockIndex: 1, bondIndex: 1, gold: 1, bitcoin: 100, realEstate: 1 }
        });
        expect(historyGlobalGdpValue(p, true)).toBe(5_000);
    });
});

describe('historyGlobalGdpUsd and historyGlobalGdpBtc', () => {
    it('historyGlobalGdpUsd ignores monetary standard', () => {
        const p = point('2026-01-01', { globalGdp: 110_000_000_000_000 });
        expect(historyGlobalGdpUsd(p)).toBe(110);
    });

    it('historyGlobalGdpBtc matches historyGlobalGdpValue for bitcoin', () => {
        const p = point('2026-01-01', { globalGdpBtc: 42 });
        expect(historyGlobalGdpBtc(p)).toBe(42);
    });
});

describe('buildGlobalGdpChartWithDualAxis', () => {
    it('puts USD before transition and BTC after', () => {
        const transition = new Date('2035-06-01');
        const history = [
            point('2035-01-01', { globalGdp: 100_000_000_000_000 }),
            point('2035-07-01', { globalGdp: 110_000_000_000_000, globalGdpBtc: 1_000_000 })
        ];
        const macro = {
            monetaryStandard: 'bitcoin',
            globalGdpBtc: 1_100_000
        } as MacroState;

        const chart = buildGlobalGdpChartWithDualAxis(history, macro, transition);
        expect(chart.datasets).toHaveLength(2);
        expect(chart.datasets[0].data).toEqual([100, null, null]);
        expect(chart.datasets[1].data).toEqual([null, 1_000_000, 1_100_000]);
        expect(chart.labels).toEqual(['x', 'x', 'Now']);
    });
});
