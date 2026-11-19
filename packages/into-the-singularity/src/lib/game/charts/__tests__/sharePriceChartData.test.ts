import { describe, expect, it } from 'vitest';
import type { AggregatedDataPoint } from '#lib/game/macro/macroHistory.js';
import { buildSharePriceChartData } from '../sharePriceChartData';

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

function makeSelectedCompany(
    overrides?: Partial<{
        id: string;
        sharePrice: number;
        sharesOutstanding: number;
        valuationAtStartOfYear: number;
    }>
) {
    return {
        id: 'company-a',
        sharePrice: 25,
        sharesOutstanding: 10,
        valuationAtStartOfYear: 100,
        ...overrides
    };
}

describe('buildSharePriceChartData', () => {
    it('returns start-of-year and current points when history is empty', () => {
        const result = buildSharePriceChartData({
            historyData: [],
            selectedCompany: makeSelectedCompany()
        });

        expect(result.labels).toEqual(['Start of Year', 'Current']);
        expect(result.datasets[0]?.data).toEqual([10, 25]);
    });

    it('falls back to the current point when shares outstanding is invalid', () => {
        const result = buildSharePriceChartData({
            historyData: [],
            selectedCompany: makeSelectedCompany({ sharesOutstanding: 0 })
        });

        expect(result.labels).toEqual(['Current']);
        expect(result.datasets[0]?.data).toEqual([25]);
    });

    it('skips leading gaps, forward-fills internal gaps, and appends the current point', () => {
        const historyData = [
            makeDataPoint('Jan', '2030-01-01', {}),
            makeDataPoint('Feb', '2030-02-01', { 'company-a': 10 }),
            makeDataPoint('Mar', '2030-03-01', {}),
            makeDataPoint('Apr', '2030-04-01', { 'company-a': 12 })
        ];

        const result = buildSharePriceChartData({
            historyData,
            selectedCompany: makeSelectedCompany({ sharePrice: 15 })
        });

        expect(result.labels).toEqual(['Feb', 'Mar', 'Apr', 'Current']);
        expect(result.datasets[0]?.data).toEqual([10, 10, 12, 15]);
        expect(result.labels).toHaveLength(result.datasets[0]?.data.length ?? 0);
    });

    it('keeps historical data when the current share price is no longer positive', () => {
        const historyData = [
            makeDataPoint('Jan', '2030-01-01', { 'company-a': 9 }),
            makeDataPoint('Feb', '2030-02-01', { 'company-a': 11 })
        ];

        const result = buildSharePriceChartData({
            historyData,
            selectedCompany: makeSelectedCompany({ sharePrice: 0 })
        });

        expect(result.labels).toEqual(['Jan', 'Feb']);
        expect(result.datasets[0]?.data).toEqual([9, 11]);
    });

    it('returns two datasets (USD and BTC) with break at transition when transition params present', () => {
        const historyData = [
            makeDataPoint('Jan', '2030-01-01', { 'company-a': 100 }),
            makeDataPoint('Mar', '2030-03-01', { 'company-a': 200 })
        ];

        const result = buildSharePriceChartData({
            historyData,
            selectedCompany: makeSelectedCompany({ sharePrice: 250 }),
            btcPerDollarAtTransition: 0.00002,
            bitcoinStandardTransitionDate: '2030-02-01T00:00:00.000Z'
        });

        expect(result.labels).toEqual(['Jan', 'Mar', 'Current']);
        expect(result.datasets).toHaveLength(2);
        expect(result.datasets[0].label).toBe('Share Price ($)');
        expect(result.datasets[0].yAxisID).toBe('y');
        expect(result.datasets[0].data).toEqual([100, null, null]);
        expect(result.datasets[1].label).toBe('Share Price (₿)');
        expect(result.datasets[1].yAxisID).toBe('y1');
        expect(result.datasets[1].data).toEqual([null, 200, 250]);
    });

    it('returns a single BTC series when all history is after the transition', () => {
        const historyData = [
            makeDataPoint('Mar', '2030-03-01', { 'company-a': 200 }),
            makeDataPoint('Apr', '2030-04-01', { 'company-a': 220 })
        ];

        const result = buildSharePriceChartData({
            historyData,
            selectedCompany: makeSelectedCompany({ sharePrice: 250 }),
            btcPerDollarAtTransition: 0.00002,
            bitcoinStandardTransitionDate: '2030-02-01T00:00:00.000Z'
        });

        expect(result.datasets).toHaveLength(1);
        expect(result.datasets[0].label).toBe('Share Price (₿)');
        expect(result.datasets[0].yAxisID).toBe('y');
        expect(result.datasets[0].data).toEqual([200, 220, 250]);
    });

    it('ignores incomplete bitcoin transition metadata and returns single normalized series', () => {
        const historyData = [makeDataPoint('Jan', '2030-01-01', { 'company-a': 100 })];

        const result = buildSharePriceChartData({
            historyData,
            selectedCompany: makeSelectedCompany({ sharePrice: 120 }),
            bitcoinStandardTransitionDate: '2030-02-01T00:00:00.000Z'
        });

        expect(result.labels).toEqual(['Jan', 'Current']);
        expect(result.datasets).toHaveLength(1);
        expect(result.datasets[0]?.data).toEqual([100, 120]);
    });
});
