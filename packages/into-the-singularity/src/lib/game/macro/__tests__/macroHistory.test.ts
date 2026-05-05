import { describe, it, expect } from 'vitest';
import {
    getHistoryForPeriod,
    filterHistoryByDateRange,
    averageIndicatorSnapshots,
    type TimePeriod,
    type AggregatedDataPoint
} from '../macroHistory';
import type { MacroHistoryEntry, MacroHistorySnapshot } from '../../types';
import { createMacroHistoryEntry, createMacroHistorySnapshot } from './helpers/macroTestUtils';

function snap(overrides: Partial<MacroHistorySnapshot> = {}): MacroHistorySnapshot {
    return createMacroHistorySnapshot(overrides);
}

function entry(date: Date, indicators?: Partial<MacroHistorySnapshot>): MacroHistoryEntry {
    return createMacroHistoryEntry(date, indicators);
}

describe('getHistoryForPeriod', () => {
    it('returns empty array for empty history', () => {
        const now = new Date('2025-06-15');
        expect(getHistoryForPeriod([], 'week', now)).toEqual([]);
        expect(getHistoryForPeriod([], 'month', now)).toEqual([]);
        expect(getHistoryForPeriod([], 'year', now)).toEqual([]);
        expect(getHistoryForPeriod([], '5years', now)).toEqual([]);
    });

    it('returns daily data for week period', () => {
        const now = new Date('2025-06-15');
        const history: MacroHistoryEntry[] = [
            entry(new Date('2025-06-10')),
            entry(new Date('2025-06-12')),
            entry(new Date('2025-06-15'))
        ];
        const result = getHistoryForPeriod(history, 'week', now);
        expect(result.length).toBe(3);
        expect(result.every(r => r.indicators && r.date && r.label)).toBe(true);
    });

    it('returns exactly 10 points for month period when history has entries in range', () => {
        const now = new Date('2025-06-15');
        const history: MacroHistoryEntry[] = [
            entry(new Date('2025-05-20')),
            entry(new Date('2025-06-01')),
            entry(new Date('2025-06-10'))
        ];
        const result = getHistoryForPeriod(history, 'month', now);
        expect(result.length).toBe(10);
        expect(result.every(r => r.indicators && r.date && r.label)).toBe(true);
    });

    it('month period includes latest snapshot just before the 30-day window (avoids empty series)', () => {
        const now = new Date('2025-06-15');
        const history: MacroHistoryEntry[] = [
            entry(new Date('2025-05-14'), {
                assetPrices: { stockIndex: 50, bondIndex: 90, gold: 100, bitcoin: 90_000, realEstate: 100 }
            })
        ];
        const result = getHistoryForPeriod(history, 'month', now);
        expect(result.length).toBe(10);
        expect(result[0].indicators.assetPrices?.stockIndex).toBe(50);
    });

    it('week period includes latest snapshot just before the 7-day window', () => {
        const now = new Date('2025-06-15');
        const history: MacroHistoryEntry[] = [entry(new Date('2025-06-07'), { marketSentiment: 0.2 })];
        const result = getHistoryForPeriod(history, 'week', now);
        expect(result.length).toBeGreaterThanOrEqual(1);
        expect(result[0].indicators.marketSentiment).toBe(0.2);
    });

    it('returns 4-week bucket aggregated data for year period (at most 14 points)', () => {
        const now = new Date('2025-06-15');
        const history: MacroHistoryEntry[] = [];
        for (let i = 0; i < 20; i++) {
            const d = new Date(now);
            d.setDate(d.getDate() - i * 20);
            history.push(entry(d, { gdpGrowthRate: 0.02 + i * 0.001 }));
        }
        const result = getHistoryForPeriod(history, 'year', now);
        expect(result.length).toBeGreaterThan(0);
        // A 365-day window spans at most 14 epoch-anchored 28-day periods
        expect(result.length).toBeLessThanOrEqual(14);
        expect(result.every(r => r.indicators && r.date && r.label)).toBe(true);
    });

    it('year period labels are stable as currentDate advances (epoch-anchored buckets)', () => {
        const history: MacroHistoryEntry[] = [
            entry(new Date('2025-01-15')),
            entry(new Date('2025-03-01')),
            entry(new Date('2025-06-01'))
        ];
        const result1 = getHistoryForPeriod(history, 'year', new Date('2025-06-15'));
        const result2 = getHistoryForPeriod(history, 'year', new Date('2025-07-20'));
        expect(result1.length).toBeGreaterThan(0);
        expect(result2.length).toBeGreaterThan(0);
        const labels1 = result1.map(r => r.label).join(',');
        const labels2 = result2.map(r => r.label).join(',');
        // Epoch-anchored buckets: same entries always map to the same bucket keys,
        // so labels are identical regardless of when the chart is rendered.
        expect(labels1).toBe(labels2);
    });

    it('year period uses earliest snapshot in each 4-week bucket (first point reflects game start)', () => {
        const now = new Date('2026-03-25');
        const history: MacroHistoryEntry[] = [
            entry(new Date('2026-03-07'), {
                assetPrices: { stockIndex: 100, bondIndex: 100, gold: 100, bitcoin: 80_000, realEstate: 100 }
            }),
            entry(new Date('2026-03-10'), {
                assetPrices: { stockIndex: 100, bondIndex: 100, gold: 100, bitcoin: 50_000, realEstate: 100 }
            }),
            entry(new Date('2026-03-14'), {
                assetPrices: { stockIndex: 100, bondIndex: 100, gold: 100, bitcoin: 11_000, realEstate: 100 }
            })
        ];
        const result = getHistoryForPeriod(history, 'year', now);
        expect(result.length).toBeGreaterThanOrEqual(1);
        const firstPoint = result[0];
        expect(firstPoint.indicators.assetPrices?.bitcoin).toBe(80_000);
    });

    it('returns half-yearly aggregated data for 5years period (up to 10 points)', () => {
        const now = new Date('2025-06-15');
        const history: MacroHistoryEntry[] = [];
        for (let m = 0; m < 24; m++) {
            const d = new Date(now.getFullYear() - 2, now.getMonth() - m, 15);
            history.push(entry(d));
        }
        const result = getHistoryForPeriod(history, '5years', now);
        expect(result.length).toBeGreaterThan(0);
        expect(result.length).toBeLessThanOrEqual(10);
    });

    it('5years period uses earliest snapshot in each half-year (first point reflects game start)', () => {
        const now = new Date('2026-08-01');
        const history: MacroHistoryEntry[] = [
            entry(new Date('2026-02-15'), {
                assetPrices: { stockIndex: 100, bondIndex: 100, gold: 100, bitcoin: 80_000, realEstate: 100 }
            }),
            entry(new Date('2026-04-01'), {
                assetPrices: { stockIndex: 105, bondIndex: 100, gold: 102, bitcoin: 95_000, realEstate: 100 }
            }),
            entry(new Date('2026-07-10'), {
                assetPrices: { stockIndex: 110, bondIndex: 100, gold: 105, bitcoin: 100_000, realEstate: 100 }
            })
        ];
        const result = getHistoryForPeriod(history, '5years', now);
        expect(result.length).toBeGreaterThanOrEqual(2);
        const firstPoint = result[0];
        expect(firstPoint.indicators.assetPrices?.bitcoin).toBe(80_000);
        expect(firstPoint.label).toMatch(/Jan|Feb|Mar|Apr|May|Jun/);
    });
});

describe('filterHistoryByDateRange', () => {
    it('returns entries within range', () => {
        const start = new Date('2025-06-01');
        const end = new Date('2025-06-15');
        const history: MacroHistoryEntry[] = [
            entry(new Date('2025-05-28')),
            entry(new Date('2025-06-05')),
            entry(new Date('2025-06-10')),
            entry(new Date('2025-06-20'))
        ];
        const result = filterHistoryByDateRange(history, start, end);
        expect(result.length).toBe(2);
        expect(result.map(r => r.date.getTime())).toContain(new Date('2025-06-05').getTime());
        expect(result.map(r => r.date.getTime())).toContain(new Date('2025-06-10').getTime());
    });

    it('supports deserialized string dates at the history boundary', () => {
        const start = new Date('2025-06-01');
        const end = new Date('2025-06-15');
        const history = [
            {
                date: '2025-06-05T00:00:00.000Z',
                indicators: snap()
            }
        ] as unknown as MacroHistoryEntry[];

        const result = filterHistoryByDateRange(history, start, end);

        expect(result).toHaveLength(1);
    });

    it('returns empty for no matches', () => {
        const start = new Date('2025-07-01');
        const end = new Date('2025-07-15');
        const history = [entry(new Date('2025-06-01')), entry(new Date('2025-06-15'))];
        expect(filterHistoryByDateRange(history, start, end)).toEqual([]);
    });
});

describe('averageIndicatorSnapshots', () => {
    it('averages multiple snapshots', () => {
        const snapshots = [snap({ gdpGrowthRate: 0.02 }), snap({ gdpGrowthRate: 0.04 }), snap({ gdpGrowthRate: 0.06 })];
        const result = averageIndicatorSnapshots(snapshots);
        expect(result.gdpGrowthRate).toBeCloseTo(0.04, 5);
        expect(result.inflationRate).toBe(0.03);
    });

    it('uses last snapshot for globalGdp, assetPrices, and companySharePrices', () => {
        const snapshots = [
            snap({
                globalGdp: 90e12,
                assetPrices: { stockIndex: 100, bondIndex: 100, gold: 100, bitcoin: 100, realEstate: 100 },
                companySharePrices: { a: 10 }
            }),
            snap({
                globalGdp: 110e12,
                assetPrices: { stockIndex: 80, bondIndex: 95, gold: 105, bitcoin: 72, realEstate: 90 },
                companySharePrices: { a: 20, b: 30 }
            })
        ];
        const result = averageIndicatorSnapshots(snapshots);
        expect(result.globalGdp).toBe(110e12);
        expect(result.assetPrices).toEqual({
            stockIndex: 80,
            bondIndex: 95,
            gold: 105,
            bitcoin: 72,
            realEstate: 90
        });
        expect(result.companySharePrices).toEqual({ a: 20, b: 30 });
    });

    it('throws on empty array', () => {
        expect(() => averageIndicatorSnapshots([])).toThrow('Cannot average empty snapshots array');
    });
});

describe('getHistoryForPeriod exhaustiveness', () => {
    it('throws for unknown period', () => {
        const history = [entry(new Date())];
        expect(() => getHistoryForPeriod(history, 'unknown' as TimePeriod, new Date())).toThrow(/Unknown period/);
    });
});
