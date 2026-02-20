import { describe, it, expect } from 'vitest';
import {
    hasSignificantChanges,
    shouldRecordByGranularity,
    createMacroSnapshotFromMacro
} from '../macroSnapshotUtils';
import type { MacroHistoryEntry, MacroHistorySnapshot } from '../../types';

function snap(overrides: Partial<MacroHistorySnapshot> = {}): MacroHistorySnapshot {
    return {
        gdpGrowthRate: 0.03,
        globalGdp: 100_000_000_000_000,
        inflationRate: 0.03,
        unemploymentRate: 0.05,
        interestRate: 0.05,
        marketSentiment: 0.5,
        bitcoinAdoption: 10,
        fiatConfidence: 80,
        btcDeflationRate: 0,
        aiWorkforcePercentage: 0.1,
        assetPrices: { stockIndex: 100, bondIndex: 100, gold: 100, bitcoin: 100, realEstate: 100 },
        companySharePrices: {},
        ...overrides
    };
}

describe('hasSignificantChanges', () => {
    it('returns false when snapshots are equal', () => {
        const s = snap();
        expect(hasSignificantChanges(s, s)).toBe(false);
        expect(hasSignificantChanges(snap(), snap())).toBe(false);
    });

    it('returns true when GDP changes by more than 0.01%', () => {
        const prev = snap({ globalGdp: 100e12 });
        const curr = snap({ globalGdp: 100e12 * 1.0002 });
        expect(hasSignificantChanges(prev, curr)).toBe(true);
    });

    it('returns true when inflation rate changes', () => {
        expect(hasSignificantChanges(snap({ inflationRate: 0.02 }), snap({ inflationRate: 0.04 }))).toBe(true);
    });

    it('returns true when market sentiment changes by more than 0.001', () => {
        expect(hasSignificantChanges(snap({ marketSentiment: 0.5 }), snap({ marketSentiment: 0.502 }))).toBe(true);
    });

    it('returns true when fiat confidence changes by more than 0.5', () => {
        expect(hasSignificantChanges(snap({ fiatConfidence: 80 }), snap({ fiatConfidence: 79 }))).toBe(true);
    });

    it('returns true when any asset price moves by more than 5%', () => {
        expect(
            hasSignificantChanges(
                snap({ assetPrices: { stockIndex: 100, bondIndex: 100, gold: 100, bitcoin: 100, realEstate: 100 } }),
                snap({ assetPrices: { stockIndex: 94, bondIndex: 100, gold: 100, bitcoin: 100, realEstate: 100 } })
            )
        ).toBe(true);
        expect(
            hasSignificantChanges(
                snap({ assetPrices: { stockIndex: 100, bondIndex: 100, gold: 100, bitcoin: 100, realEstate: 100 } }),
                snap({ assetPrices: { stockIndex: 100, bondIndex: 100, gold: 100, bitcoin: 94, realEstate: 100 } })
            )
        ).toBe(true);
    });

    it('returns false when asset price moves by 5% or less', () => {
        expect(
            hasSignificantChanges(
                snap({ assetPrices: { stockIndex: 100, bondIndex: 100, gold: 100, bitcoin: 100, realEstate: 100 } }),
                snap({ assetPrices: { stockIndex: 96, bondIndex: 100, gold: 100, bitcoin: 100, realEstate: 100 } })
            )
        ).toBe(false);
    });
});

describe('shouldRecordByGranularity', () => {
    it('returns true when no previous entry', () => {
        expect(shouldRecordByGranularity(null, new Date(2025, 5, 15), false, 0, 0)).toBe(true);
    });

    it('records daily for first 10 entries (new game)', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2025, 5, 1),
            indicators: snap()
        };
        expect(shouldRecordByGranularity(previous, new Date(2025, 5, 2), false, 1, 1)).toBe(true);
    });

    it('returns false when 1 day gap after first 10 entries (uses 3-day tier)', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2025, 5, 1),
            indicators: snap()
        };
        expect(shouldRecordByGranularity(previous, new Date(2025, 5, 2), true, 10, 5)).toBe(false);
    });

    it('returns true when within recent year and 7+ days since last entry', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2025, 5, 1),
            indicators: snap()
        };
        const currentDate = new Date(2025, 5, 10); // 9 days later
        expect(shouldRecordByGranularity(previous, currentDate, false, 10, 5)).toBe(true);
    });

    it('returns false when within last 30 days and fewer than 3 days since last entry', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2025, 5, 10),
            indicators: snap()
        };
        const currentDate = new Date(2025, 5, 11); // 1 day later
        expect(shouldRecordByGranularity(previous, currentDate, false, 10, 5)).toBe(false);
    });

    it('returns true when within last 30 days and 3+ days since last entry', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2025, 5, 10),
            indicators: snap()
        };
        const currentDate = new Date(2025, 5, 14); // 4 days later
        expect(shouldRecordByGranularity(previous, currentDate, false, 10, 5)).toBe(true);
    });

    it('returns true when 31-365 days since last entry and 7+ days gap (weekly tier)', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2025, 0, 1),
            indicators: snap()
        };
        const currentDate = new Date(2025, 1, 15); // 45 days later - weekly tier when history < 58
        expect(shouldRecordByGranularity(previous, currentDate, false, 10, 5)).toBe(true);
    });

    it('uses 3-day in year 1 when previous < 7 days ago and fewer than 10 in last 30 days', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2025, 2, 1),
            indicators: snap()
        };
        const currentDate = new Date(2025, 2, 5); // 4 days - year 1 (history 57), 4 >= 3
        expect(shouldRecordByGranularity(previous, currentDate, false, 57, 5)).toBe(true);
    });

    it('does not record when cap reached (10 in last 30 days) and gap < 30 days', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2025, 2, 1),
            indicators: snap()
        };
        const currentDate = new Date(2025, 2, 5); // 4 days - cap reached, monthly requires 30
        expect(shouldRecordByGranularity(previous, currentDate, false, 58, 10)).toBe(false);
    });

    it('does not record when cap reached and 14-day gap (monthly requires 30)', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2025, 2, 1),
            indicators: snap()
        };
        const currentDate = new Date(2025, 2, 15); // 14 days - cap reached, monthly requires 30
        expect(shouldRecordByGranularity(previous, currentDate, false, 58, 10)).toBe(false);
    });

    it('uses monthly when 10+ entries in last 30 days (cap reached) and 31+ day gap', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2025, 2, 1),
            indicators: snap()
        };
        const currentDate = new Date(2025, 2, 15); // 14 days - entriesInLast30Days=10, cap reached
        expect(shouldRecordByGranularity(previous, currentDate, false, 58, 10)).toBe(false);
    });

    it('uses monthly for 31+ day gaps', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2025, 2, 1),
            indicators: snap()
        };
        const currentDate = new Date(2025, 4, 5); // 64 days - last-year tier, 64 >= 30
        expect(shouldRecordByGranularity(previous, currentDate, false, 58, 5)).toBe(true);
    });

    it('records when crossing year boundary (for 5-year chart)', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2024, 11, 31),
            indicators: snap()
        };
        const currentDate = new Date(2025, 0, 1); // Jan 1 - new year
        expect(shouldRecordByGranularity(previous, currentDate, false, 58, 10)).toBe(true);
    });

});

describe('createMacroSnapshotFromMacro', () => {
    it('returns snapshot with companySharePrices empty', () => {
        const macro = {
            gdpGrowthRate: 0.02,
            globalGdp: 90e12,
            inflationRate: 0.02,
            unemploymentRate: 0.04,
            interestRate: 0.04,
            marketSentiment: 0.6,
            bitcoinAdoption: 5,
            fiatConfidence: 75,
            btcDeflationRate: 0,
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 100, bitcoin: 100, realEstate: 100 },
            globalAIPopulation: { total: 0, byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 } },
            achievedMilestones: []
        } as unknown as Parameters<typeof createMacroSnapshotFromMacro>[0];
        const result = createMacroSnapshotFromMacro(macro);
        expect(result.globalGdp).toBe(90e12);
        expect(result.companySharePrices).toEqual({});
    });
});
