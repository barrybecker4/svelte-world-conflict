import { describe, expect, it } from 'vitest';
import type { AggregatedDataPoint } from '#lib/game/macro/macroHistory.js';
import {
    buildFallbackSharePricePoints,
    buildHistoricalSharePricePoints,
    buildHistoricalSharePricePointsDual
} from '../sharePriceChartSeries';

function makeDataPoint(label: string, date: string, companySharePrices: Record<string, number>): AggregatedDataPoint {
    return {
        date: new Date(date),
        label,
        indicators: {
            gdpGrowthRate: 0,
            globalGdp: 0,
            inflationRate: 0,
            unemploymentRate: 0,
            interestRate: 0,
            debtToGdp: 1,
            marketSentiment: 0,
            bitcoinAdoption: 0,
            fiatConfidence: 0,
            btcDeflationRate: 0,
            aiWorkforcePercentage: 0,
            assetPrices: {
                stockIndex: 0,
                bondIndex: 0,
                gold: 0,
                bitcoin: 0,
                realEstate: 0
            },
            companySharePrices
        }
    };
}

describe('buildFallbackSharePricePoints', () => {
    it('returns both anchors when start-of-year and current exist', () => {
        expect(buildFallbackSharePricePoints(25, 10)).toEqual([
            { label: 'Start of Year', price: 10 },
            { label: 'Current', price: 25 }
        ]);
    });

    it('returns only start when current is null', () => {
        expect(buildFallbackSharePricePoints(null, 10)).toEqual([{ label: 'Start of Year', price: 10 }]);
    });

    it('returns only current when start is null', () => {
        expect(buildFallbackSharePricePoints(25, null)).toEqual([{ label: 'Current', price: 25 }]);
    });

    it('returns empty when both null', () => {
        expect(buildFallbackSharePricePoints(null, null)).toEqual([]);
    });
});

describe('buildHistoricalSharePricePointsDual', () => {
    it('splits USD vs BTC by transition date and appends Current in BTC only', () => {
        const historyData = [
            makeDataPoint('Jan', '2030-01-01', { c1: 100 }),
            makeDataPoint('Mar', '2030-03-01', { c1: 0.002 })
        ];
        const r = buildHistoricalSharePricePointsDual({
            companyId: 'c1',
            historyData,
            bitcoinStandardTransitionDate: '2030-02-01T00:00:00.000Z',
            currentPriceBtc: 0.003
        });
        expect(r.labels).toEqual(['Jan', 'Mar', 'Current']);
        expect(r.usdData).toEqual([100, null, null]);
        expect(r.btcData).toEqual([null, 0.002, 0.003]);
    });

    it('returns empty series when transition date missing', () => {
        const historyData = [makeDataPoint('Jan', '2030-01-01', { c1: 1 })];
        expect(
            buildHistoricalSharePricePointsDual({
                companyId: 'c1',
                historyData,
                bitcoinStandardTransitionDate: null,
                currentPriceBtc: 1
            })
        ).toEqual({ labels: [], usdData: [], btcData: [] });
    });
});

describe('buildHistoricalSharePricePoints', () => {
    it('forward-fills through trailing rows without persisted price', () => {
        const historyData = [
            makeDataPoint('Jan', '2030-01-01', { 'co-a': 10 }),
            makeDataPoint('Feb', '2030-02-01', {}),
            makeDataPoint('Mar', '2030-03-01', {})
        ];
        const points = buildHistoricalSharePricePoints({
            companyId: 'co-a',
            historyData,
            btcPerDollarAtTransition: undefined,
            bitcoinStandardTransitionDate: null
        });
        expect(points.map(p => p.label)).toEqual(['Jan', 'Feb', 'Mar']);
        expect(points.map(p => p.price)).toEqual([10, 10, 10]);
    });

    it('skips leading gaps and does not emit points until first valid price', () => {
        const historyData = [makeDataPoint('Jan', '2030-01-01', {}), makeDataPoint('Feb', '2030-02-01', { 'co-a': 5 })];
        const points = buildHistoricalSharePricePoints({
            companyId: 'co-a',
            historyData
        });
        expect(points).toEqual([{ label: 'Feb', price: 5 }]);
    });
});
