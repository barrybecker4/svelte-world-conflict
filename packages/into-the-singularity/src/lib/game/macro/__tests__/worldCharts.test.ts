import { describe, expect, it } from 'vitest';
import { buildWorldCharts } from '../worldCharts';
import {
    createMacroHistoryEntry,
    createMacroState
} from './helpers/macroTestUtils';

describe('buildWorldCharts', () => {
    it('shows fiat GDP in trillions and appends the current point', () => {
        const historyData = [
            createMacroHistoryEntry(new Date('2026-01-01'), {
                globalGdp: 120_000_000_000_000,
                gdpGrowthRate: 0.04
            }),
            createMacroHistoryEntry(new Date('2026-02-01'), {
                globalGdp: 125_000_000_000_000,
                gdpGrowthRate: 0.05
            })
        ].map((entry, index) => ({
            ...entry,
            label: `Point ${index + 1}`
        }));

        const macro = createMacroState({
            monetaryStandard: 'fiat',
            globalGdp: 130_000_000_000_000,
            gdpGrowthRate: 0.06
        });

        const charts = buildWorldCharts({ historyData, macro });

        expect(charts.globalGdpChartData.datasets[0].label).toBe('Global GDP ($T)');
        expect(charts.globalGdpChartData.datasets[0].data).toEqual([120, 125, 130]);
        expect(charts.gdpChartData.datasets[0].data).toEqual([4, 5, 6]);
        expect(charts.gdpChartData.labels).toEqual(['Point 1', 'Point 2', 'Now']);
    });

    it('shows bitcoin GDP and deflation correctly under bitcoin standard', () => {
        const historyData = [
            createMacroHistoryEntry(new Date('2026-01-01'), {
                globalGdp: 120_000_000_000_000,
                globalGdpBtc: 1_200_000,
                btcDeflationRate: 0.02,
                assetPrices: {
                    stockIndex: 100,
                    bondIndex: 100,
                    gold: 100,
                    bitcoin: 120_000,
                    realEstate: 100
                }
            })
        ].map(entry => ({ ...entry, label: 'Start' }));

        const macro = createMacroState({
            monetaryStandard: 'bitcoin',
            globalGdpBtc: 1_400_000,
            btcDeflationRate: 0.03
        });

        const charts = buildWorldCharts({ historyData, macro });

        expect(charts.globalGdpChartData.datasets[0].label).toBe('Global GDP (₿)');
        expect(charts.globalGdpChartData.datasets[0].data).toEqual([1_200_000, 1_400_000]);
        expect(charts.inflationChartData.datasets[0].data).toEqual([-2, -3]);
    });

    it('returns two Global GDP datasets (USD and BTC) with break at transition when bitcoin standard has transition date', () => {
        const transitionDate = new Date('2035-06-01');
        const historyData = [
            {
                ...createMacroHistoryEntry(new Date('2035-01-01'), {
                    globalGdp: 120_000_000_000_000
                }),
                date: new Date('2035-01-01'),
                label: 'Pre'
            } as any,
            {
                ...createMacroHistoryEntry(new Date('2035-07-01'), {
                    globalGdp: 130_000_000_000_000,
                    globalGdpBtc: 1_100_000
                }),
                date: new Date('2035-07-01'),
                label: 'Post'
            } as any
        ];

        const macro = createMacroState({
            monetaryStandard: 'bitcoin',
            bitcoinStandardTransitionDate: transitionDate,
            globalGdpBtc: 1_300_000
        });

        const charts = buildWorldCharts({ historyData, macro });

        expect(charts.globalGdpChartData.datasets).toHaveLength(2);
        expect(charts.globalGdpChartData.datasets[0].label).toBe('Global GDP ($T)');
        expect(charts.globalGdpChartData.datasets[0].yAxisID).toBe('y');
        expect(charts.globalGdpChartData.datasets[0].data).toEqual([120, null, null]);
        expect(charts.globalGdpChartData.datasets[1].label).toBe('Global GDP (₿)');
        expect(charts.globalGdpChartData.datasets[1].yAxisID).toBe('y1');
        expect(charts.globalGdpChartData.datasets[1].data).toEqual([null, 1_100_000, 1_300_000]);
        expect(charts.globalGdpChartData.labels).toEqual(['Pre', 'Post', 'Now']);
    });
});
