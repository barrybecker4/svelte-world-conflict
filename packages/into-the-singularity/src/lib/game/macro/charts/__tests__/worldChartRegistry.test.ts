import { describe, expect, it } from 'vitest';
import type { AggregatedDataPoint } from '../../macroHistory';
import { buildWorldChartRecord } from '../worldChartRegistry';
import type { MacroState } from '$lib/game/types';

function makePoint(
    label: string,
    date: string,
    overrides: Partial<AggregatedDataPoint['indicators']> = {}
): AggregatedDataPoint {
    return {
        label,
        date: new Date(date),
        indicators: {
            gdpGrowthRate: 0.03,
            globalGdp: 100_000_000_000_000,
            inflationRate: 0.02,
            unemploymentRate: 0.05,
            interestRate: 0.04,
            debtToGdp: 1,
            marketSentiment: 0.5,
            bitcoinAdoption: 10,
            fiatConfidence: 80,
            btcDeflationRate: 0.01,
            aiWorkforcePercentage: 0.1,
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 100, bitcoin: 100_000, realEstate: 100 },
            companySharePrices: {},
            ...overrides
        }
    };
}

function makeMacro(overrides: Partial<MacroState> = {}): MacroState {
    return {
        gdpGrowthRate: 0.03,
        globalGdp: 120_000_000_000_000,
        inflationRate: 0.02,
        interestRate: 0.04,
        unemploymentRate: 0.05,
        debtToGdp: 1,
        laborForce: 100_000_000,
        assetPrices: { stockIndex: 100, bondIndex: 100, gold: 100, bitcoin: 100_000, realEstate: 100 },
        marketSentiment: 0.5,
        fearIndex: 20,
        monetaryStandard: 'fiat',
        fiatConfidence: 80,
        bitcoinAdoption: 10,
        btcCirculatingSupply: 19_500_000,
        btcDeflationRate: 0.01,
        cumulativeInflation: 0,
        yearsOnBtcStandard: 0,
        achievedMilestones: [],
        achievedMilestoneDates: {},
        aggregateHumanityTechAcceleration: 0,
        aggregateHumanityOpenResearch: 0,
        globalAIPopulation: {
            total: 0,
            byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 }
        },
        aiProductivityGain: 0,
        energyCostMultiplier: 1,
        techProgressMultiplier: {},
        globalPopulation: 8_000_000_000,
        lifeExpectancy: 75,
        ubiAmount: 0,
        politicalStability: 80,
        regulatoryEnvironment: {
            ai_ml: 0.5,
            biotech: 0.5,
            robotics: 0.5,
            semiconductors: 0.5,
            energy: 0.5,
            consumer_tech: 0.5,
            defense: 0.5,
            finance: 0.5
        },
        activeEvents: [],
        pendingCascades: [],
        occurredEventIds: [],
        policyDecisions: new Map(),
        pendingPolicyQuestions: [],
        yearsElapsed: 0,
        singularityReached: false,
        interestRateHistory: [0.04],
        effectiveInterestRate: 0.04,
        marketStress: 0,
        expectedInflation: 0.02,
        expectedInterestRate: 0.04,
        unemploymentHistory: [0.05],
        previousUnemploymentRate: 0.05,
        aggregateWealth: 0,
        previousAggregateWealth: 0,
        wealthChangeRate: 0,
        assetCorrelations: {
            stockBond: -0.3,
            stockGold: -0.2,
            stockBitcoin: 0.4,
            stockRealEstate: 0.6,
            bondGold: 0.3,
            bondBitcoin: -0.2,
            bondRealEstate: -0.4,
            goldBitcoin: 0.1,
            goldRealEstate: 0.1,
            bitcoinRealEstate: 0.1
        },
        ...overrides
    };
}

describe('worldChartRegistry', () => {
    it('uses inflation in fiat and negative deflation in bitcoin', () => {
        const history = [makePoint('H1', '2030-01-01', { inflationRate: 0.03, btcDeflationRate: 0.02 })];

        const fiatCharts = buildWorldChartRecord(history, makeMacro({ monetaryStandard: 'fiat', inflationRate: 0.04 }));
        expect(fiatCharts.inflationChartData.datasets[0].data).toEqual([3, 4]);

        const btcCharts = buildWorldChartRecord(
            history,
            makeMacro({ monetaryStandard: 'bitcoin', btcDeflationRate: 0.05 })
        );
        expect(btcCharts.inflationChartData.datasets[0].data).toEqual([-2, -5]);
    });

    it('uses fiat inflation from history before transition date, deflation after (btc std)', () => {
        const transition = new Date('2040-12-01');
        const history = [
            makePoint('Fiat era', '2040-06-01', { inflationRate: 0.6, btcDeflationRate: 0 }),
            makePoint('BTC era', '2041-06-01', { inflationRate: 0, btcDeflationRate: 0.02 })
        ];

        const charts = buildWorldChartRecord(
            history,
            makeMacro({
                monetaryStandard: 'bitcoin',
                bitcoinStandardTransitionDate: transition,
                btcDeflationRate: 0.025
            })
        );

        expect(charts.inflationChartData.datasets[0].data).toEqual([60, -2, -2.5]);
    });

    it('builds dual-axis global GDP around transition date', () => {
        const history = [
            makePoint('Pre', '2035-01-01', { globalGdp: 120_000_000_000_000 }),
            makePoint('Post', '2035-07-01', { globalGdp: 130_000_000_000_000, globalGdpBtc: 1_100_000 })
        ];

        const charts = buildWorldChartRecord(
            history,
            makeMacro({
                monetaryStandard: 'bitcoin',
                bitcoinStandardTransitionDate: new Date('2035-06-01'),
                globalGdpBtc: 1_300_000
            })
        );

        expect(charts.globalGdpChartData.datasets).toHaveLength(2);
        expect(charts.globalGdpChartData.datasets[0].data).toEqual([120, null, null]);
        expect(charts.globalGdpChartData.datasets[1].data).toEqual([null, 1_100_000, 1_300_000]);
        expect(charts.globalGdpChartData.labels).toEqual(['Pre', 'Post', 'Now']);
    });

    it('parses transition date from serialized string', () => {
        const history = [makePoint('Only', '2036-01-01', { globalGdp: 140_000_000_000_000, globalGdpBtc: 2_000_000 })];
        const charts = buildWorldChartRecord(
            history,
            makeMacro({
                monetaryStandard: 'bitcoin',
                bitcoinStandardTransitionDate: '2035-12-31' as unknown as Date,
                globalGdpBtc: 2_100_000
            })
        );

        expect(charts.globalGdpChartData.datasets).toHaveLength(1);
        expect(charts.globalGdpChartData.datasets[0].label).toBe('Global GDP (₿)');
        expect(charts.globalGdpChartData.datasets[0].yAxisID).toBe('y');
        expect(charts.globalGdpChartData.datasets[0].data).toEqual([2_000_000, 2_100_000]);
    });

    it('maps AI productivity gain history and live macro to chart scale x100', () => {
        const history = [makePoint('H1', '2030-01-01', { aiProductivityGain: 0.25 })];
        const charts = buildWorldChartRecord(history, makeMacro({ aiProductivityGain: 0.4 }));
        expect(charts.aiProductivityChartData.datasets[0].data).toEqual([25, 40]);
    });
});
