import { describe, it, expect } from 'vitest';
import {
    getChartLabelsWithNow,
    historyPricesForAsset,
    appendCurrentPrice,
    buildAssetChartDataset,
    buildAllMarketChartDatas,
    ASSET_KEYS,
    CHART_COLORS,
    ASSET_LABELS
} from '../marketsChartData';
import type { AggregatedDataPoint } from '../macroHistory';

function makeDataPoint(label: string, stockIndex: number, bondIndex: number, date?: Date): AggregatedDataPoint {
    return {
        date: date ?? new Date(),
        label,
        indicators: {
            assetPrices: { stockIndex, bondIndex, gold: 0, bitcoin: 0, realEstate: 0 },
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
            companySharePrices: {}
        }
    } as AggregatedDataPoint;
}

describe('getChartLabelsWithNow', () => {
    it('returns labels only when hasMacro is false', () => {
        const history = [makeDataPoint('Jan', 1, 2)];
        expect(getChartLabelsWithNow(history, false)).toEqual(['Jan']);
    });

    it('appends Now when hasMacro is true', () => {
        const history = [makeDataPoint('Jan', 1, 2)];
        expect(getChartLabelsWithNow(history, true)).toEqual(['Jan', 'Now']);
    });
});

describe('historyPricesForAsset', () => {
    it('maps history to prices for asset key', () => {
        const history = [makeDataPoint('a', 100, 50), makeDataPoint('b', 110, 55)];
        const prices = historyPricesForAsset(history, 'stockIndex', 90);
        expect(prices).toEqual([100, 110]);
    });

    it('uses currentPrice when asset price missing or zero', () => {
        const history = [makeDataPoint('a', 0, 50), makeDataPoint('b', 100, 0)];
        expect(historyPricesForAsset(history, 'stockIndex', 99)).toEqual([99, 100]);
        expect(historyPricesForAsset(history, 'bondIndex', 88)).toEqual([50, 88]);
    });
});

describe('appendCurrentPrice', () => {
    it('appends current when hasMacro and current defined', () => {
        expect(appendCurrentPrice([1, 2], 3, true)).toEqual([1, 2, 3]);
    });

    it('returns unchanged when no macro', () => {
        expect(appendCurrentPrice([1, 2], 3, false)).toEqual([1, 2]);
    });

    it('returns unchanged when current null/undefined', () => {
        expect(appendCurrentPrice([1, 2], undefined, true)).toEqual([1, 2]);
        expect(appendCurrentPrice([1, 2], null as any, true)).toEqual([1, 2]);
    });
});

describe('buildAssetChartDataset', () => {
    it('returns dataset with label, data, color', () => {
        const history = [makeDataPoint('Jan', 10, 20)];
        const ds = buildAssetChartDataset('stockIndex', history, 10, true, '#fff', 'Stock Index');
        expect(ds.label).toBe('Stock Index');
        expect(ds.data).toEqual([10, 10]);
        expect(ds.color).toBe('#fff');
    });
});

describe('buildAllMarketChartDatas', () => {
    it('returns record with all asset keys', () => {
        const history = [makeDataPoint('Jan', 1, 2)];
        const macro = {
            assetPrices: { stockIndex: 1, bondIndex: 2, gold: 3, bitcoin: 4, realEstate: 5 }
        } as any;
        const labels = ['Jan', 'Now'];
        const result = buildAllMarketChartDatas(history, macro, labels);
        for (const key of ASSET_KEYS) {
            expect(result[key]).toBeDefined();
            expect(result[key].labels).toEqual(labels);
            expect(result[key].datasets.length).toBe(1);
            expect(result[key].datasets[0].label).toBe(ASSET_LABELS[key]);
            expect(result[key].datasets[0].color).toBe(CHART_COLORS[key]);
        }
    });

    it('appends Now with current price when macro present', () => {
        const history = [makeDataPoint('Jan', 100, 50)];
        const macro = { assetPrices: { stockIndex: 105, bondIndex: 55 } } as any;
        const result = buildAllMarketChartDatas(history, macro, ['Jan', 'Now']);
        expect(result.stockIndex.datasets[0].data).toEqual([100, 105]);
    });

    it('returns two datasets per asset (USD and BTC) under Bitcoin standard with transition date', () => {
        const transitionDate = new Date('2035-06-01');
        const history = [
            makeDataPoint('Pre', 5000, 110, new Date('2035-01-01')),
            makeDataPoint('Post', 0.04, 0.002, new Date('2035-07-01'))
        ];
        const macro = {
            monetaryStandard: 'bitcoin',
            bitcoinStandardTransitionDate: transitionDate,
            btcPerDollarAtTransition: 0.00002,
            assetPrices: {
                stockIndex: 0.05,
                bondIndex: 0.002,
                gold: 0.001,
                bitcoin: 1,
                realEstate: 0.02
            }
        } as any;
        const labels = ['Pre', 'Post', 'Now'];
        const result = buildAllMarketChartDatas(history, macro, labels);

        expect(result.stockIndex.datasets).toHaveLength(2);
        expect(result.stockIndex.datasets[0].label).toBe('Stock Index ($)');
        expect(result.stockIndex.datasets[0].yAxisID).toBe('y');
        expect(result.stockIndex.datasets[0].data).toEqual([5000, null, null]);
        expect(result.stockIndex.datasets[1].label).toBe('Stock Index (₿)');
        expect(result.stockIndex.datasets[1].yAxisID).toBe('y1');
        expect(result.stockIndex.datasets[1].data).toEqual([null, 0.1, 0.05]);

        expect(result.gold.datasets).toHaveLength(1);
        expect(result.gold.datasets[0].label).toBe('Gold (oz) (₿)');
        expect(result.gold.datasets[0].data).toEqual([null, null, 0.001]);
    });

    it('uses stored BTC prices when all history points are post-transition (no fiat in window)', () => {
        const transitionDate = new Date('2035-06-01');
        const history: AggregatedDataPoint[] = [
            {
                date: new Date('2035-07-01'),
                label: 'Post1',
                indicators: {
                    assetPrices: {
                        stockIndex: 0.08,
                        bondIndex: 0.002,
                        gold: 0.35,
                        bitcoin: 1,
                        realEstate: 0.007
                    },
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
                    companySharePrices: {}
                }
            } as AggregatedDataPoint,
            {
                date: new Date('2035-08-01'),
                label: 'Post2',
                indicators: {
                    assetPrices: { stockIndex: 0.03, bondIndex: 0, gold: 0.15, bitcoin: 1, realEstate: 0.01 },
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
                    companySharePrices: {}
                }
            } as AggregatedDataPoint
        ];
        const macro = {
            monetaryStandard: 'bitcoin',
            bitcoinStandardTransitionDate: transitionDate,
            btcPerDollarAtTransition: 0.00002,
            initialStockIndex: 5000,
            initialGoldPrice: 20000,
            initialRealEstateIndex: 400,
            assetPricesAtBtcTransition: { stockIndex: 0.1, bondIndex: 0.002, gold: 0.4, realEstate: 0.008 },
            assetPrices: {
                stockIndex: 0.05,
                bondIndex: 0.002,
                gold: 0.2,
                bitcoin: 1,
                realEstate: 0.01
            }
        } as any;
        const labels = ['Post1', 'Post2', 'Now'];
        const result = buildAllMarketChartDatas(history, macro, labels);

        expect(result.stockIndex.datasets).toHaveLength(1);
        expect(result.stockIndex.datasets[0].label).toBe('Stock Index (₿)');
        expect(result.stockIndex.datasets[0].yAxisID).toBe('y');
        expect(result.stockIndex.datasets[0].data).toEqual([0.08, 0.03, 0.05]);

        expect(result.gold.datasets).toHaveLength(1);
        expect(result.gold.datasets[0].data).toEqual([0.35, 0.15, 0.2]);

        expect(result.realEstate.datasets).toHaveLength(1);
        expect(result.realEstate.datasets[0].data).toEqual([0.007, 0.01, 0.01]);
    });
});
