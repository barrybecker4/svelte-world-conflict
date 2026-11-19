import { describe, expect, it } from 'vitest';
import type { MacroHistoryEntry, MacroHistorySnapshot } from '#lib/game/types.js';
import { aggregateBy4WeekBuckets, aggregateHalfYearlyData, aggregateLastMonthInto10Buckets } from '../buckets';

function makeSnapshot(overrides: Partial<MacroHistorySnapshot> = {}): MacroHistorySnapshot {
    return {
        gdpGrowthRate: 0.02,
        globalGdp: 100_000_000_000_000,
        inflationRate: 0.03,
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
    };
}

function makeEntry(date: string, overrides: Partial<MacroHistorySnapshot> = {}): MacroHistoryEntry {
    return {
        date: new Date(date),
        indicators: makeSnapshot(overrides)
    };
}

describe('aggregateLastMonthInto10Buckets', () => {
    it('throws when date range has zero span but contains points', () => {
        const d = new Date('2030-01-15T12:00:00Z');
        expect(() => aggregateLastMonthInto10Buckets([makeEntry('2030-01-15T12:00:00Z')], d, d)).toThrow(
            /requires endDate after startDate/
        );
    });

    it('returns empty when range has no data', () => {
        const startDate = new Date('2030-01-01');
        const endDate = new Date('2030-01-31');
        expect(aggregateLastMonthInto10Buckets([], startDate, endDate)).toEqual([]);
    });

    it('returns ten points and forward-fills sparse buckets', () => {
        const startDate = new Date('2030-01-01T00:00:00Z');
        const endDate = new Date('2030-01-31T00:00:00Z');
        const history = [
            makeEntry('2030-01-02T00:00:00Z', { marketSentiment: 0.25 }),
            makeEntry('2030-01-20T00:00:00Z', { marketSentiment: 0.8 })
        ];

        const points = aggregateLastMonthInto10Buckets(history, startDate, endDate);

        expect(points).toHaveLength(10);
        expect(points[0].indicators.marketSentiment).toBe(0.25);
        expect(points[1].indicators.marketSentiment).toBe(0.25);
        expect(points[6].indicators.marketSentiment).toBe(0.8);
        expect(points[9].indicators.marketSentiment).toBe(0.8);
    });
});

describe('aggregateBy4WeekBuckets', () => {
    it('keeps earliest value from each 4-week bucket', () => {
        const history = [
            makeEntry('2030-01-01T00:00:00Z', { bitcoinAdoption: 10 }),
            makeEntry('2030-01-20T00:00:00Z', { bitcoinAdoption: 20 }),
            makeEntry('2030-02-10T00:00:00Z', { bitcoinAdoption: 35 })
        ];
        const startDate = new Date('2029-12-25T00:00:00Z');
        const endDate = new Date('2030-02-20T00:00:00Z');

        const points = aggregateBy4WeekBuckets(history, startDate, endDate);

        expect(points).toHaveLength(3);
        expect(points[0].indicators.bitcoinAdoption).toBe(10);
        expect(points[1].indicators.bitcoinAdoption).toBe(20);
        expect(points[2].indicators.bitcoinAdoption).toBe(35);
    });
});

describe('aggregateHalfYearlyData', () => {
    it('returns sorted half-year points by date', () => {
        const history = [
            makeEntry('2030-09-01T00:00:00Z', { fiatConfidence: 45 }),
            makeEntry('2030-02-01T00:00:00Z', { fiatConfidence: 70 })
        ];

        const points = aggregateHalfYearlyData(
            history,
            new Date('2030-01-01T00:00:00Z'),
            new Date('2030-12-31T00:00:00Z')
        );

        expect(points).toHaveLength(2);
        expect(points[0].date < points[1].date).toBe(true);
        expect(points[0].indicators.fiatConfidence).toBe(70);
        expect(points[1].indicators.fiatConfidence).toBe(45);
    });
});
