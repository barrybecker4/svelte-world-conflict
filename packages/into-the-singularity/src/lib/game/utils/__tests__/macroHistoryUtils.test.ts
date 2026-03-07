import { describe, it, expect } from 'vitest';
import {
    hasSignificantChanges,
    shouldRecordByGranularity,
    createMacroSnapshotFromMacro,
    createMacroSnapshotFromGameState
} from '../macroSnapshotUtils';
import type { MacroHistoryEntry, MacroHistorySnapshot, GameState, Company } from '../../types';

function snap(overrides: Partial<MacroHistorySnapshot> = {}): MacroHistorySnapshot {
    return {
        gdpGrowthRate: 0.03,
        globalGdp: 100_000_000_000_000,
        inflationRate: 0.03,
        unemploymentRate: 0.05,
        interestRate: 0.05,
        debtToGdp: 1.0,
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
        expect(shouldRecordByGranularity(null, new Date(2025, 5, 15), 0, 0, 0)).toBe(true);
    });

    it('does not record at 1-day gap even early in the game', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2025, 5, 1),
            indicators: snap()
        };
        // gap = 1 < 3; entriesInLast30Days = 1 < 10 but gap check fails — no daily bootstrap
        expect(shouldRecordByGranularity(previous, new Date(2025, 5, 2), 1, 1, 1)).toBe(false);
    });

    it('records at 3-day gap early in the game (natural bootstrap)', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2025, 5, 1),
            indicators: snap()
        };
        // gap = 3 >= 3; entriesInLast30Days = 1 < 10 → record
        expect(shouldRecordByGranularity(previous, new Date(2025, 5, 4), 1, 1, 1)).toBe(true);
    });

    it('does not record when last-month full and gap < 3', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2025, 5, 1),
            indicators: snap()
        };
        // entriesInLast30Days 10 >= 10; gap 1 < 3 → no record
        expect(shouldRecordByGranularity(previous, new Date(2025, 5, 2), 30, 10, 0)).toBe(false);
    });

    it('does not record when last-month window is full (10+ entries)', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2025, 5, 1),
            indicators: snap()
        };
        const currentDate = new Date(2025, 5, 5); // 4 days; but window is already full
        expect(shouldRecordByGranularity(previous, currentDate, 50, 25, 25)).toBe(false);
    });

    it('records when last-month window is low and 3+ days since last entry', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2025, 5, 10),
            indicators: snap()
        };
        const currentDate = new Date(2025, 5, 14); // 4 days; few entries in window
        expect(shouldRecordByGranularity(previous, currentDate, 25, 0, 0)).toBe(true);
    });

    it('does not record when last-month window is low but gap < 3', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2025, 5, 1),
            indicators: snap()
        };
        // entriesInLast30Days 1 < 10 but gap = 1 < 3 so last-month check does not fire
        expect(shouldRecordByGranularity(previous, new Date(2025, 5, 2), 15, 1, 1)).toBe(false);
    });

    it('records when last-month is low even with large gap (old entry aged out)', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2025, 2, 1),
            indicators: snap()
        };
        // 64-day gap; entriesInLast30Days = 0: last-month tier fires (0 < 10, gap >= 3)
        const currentDate = new Date(2025, 4, 5);
        expect(shouldRecordByGranularity(previous, currentDate, 58, 0, 5)).toBe(true);
    });

    it('records when crossing year boundary (for 5-year chart)', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2024, 11, 31),
            indicators: snap()
        };
        const currentDate = new Date(2025, 0, 1); // Jan 1 - new year
        expect(shouldRecordByGranularity(previous, currentDate, 58, 10, 50)).toBe(true);
    });

    it('records when crossing half-year boundary (e.g. Jul 1 for 5-year chart)', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2025, 5, 30),
            indicators: snap()
        };
        const currentDate = new Date(2025, 6, 1); // Jul 1 - new half-year
        expect(shouldRecordByGranularity(previous, currentDate, 58, 10, 50)).toBe(true);
    });

    it('does not record when last-month full and no year boundary', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2025, 0, 1),
            indicators: snap()
        };
        // Stable state: 10 entries in last 30 days, no year boundary, gap = 3
        const currentDate = new Date(2025, 0, 4);
        expect(shouldRecordByGranularity(previous, currentDate, 50, 10, 50)).toBe(false);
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

describe('createMacroSnapshotFromGameState', () => {
    it('populates companySharePrices for active companies with finite sharePrice', () => {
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
        const companies = new Map([
            ['c1', { id: 'c1', status: 'active', sharePrice: 50 } as unknown as Company],
            ['c2', { id: 'c2', status: 'active', sharePrice: 100 } as unknown as Company]
        ]);
        const state = { macro, companies } as unknown as GameState;
        const result = createMacroSnapshotFromGameState(state);
        expect(result.companySharePrices).toEqual({ c1: 50, c2: 100 });
    });

    it('excludes bankrupt companies and those with non-finite sharePrice', () => {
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
        const companies = new Map([
            ['active', { id: 'active', status: 'active', sharePrice: 10 } as unknown as Company],
            ['bankrupt', { id: 'bankrupt', status: 'bankrupt', sharePrice: 0 } as unknown as Company],
            ['nanPrice', { id: 'nanPrice', status: 'active', sharePrice: NaN } as unknown as Company]
        ]);
        const state = { macro, companies } as unknown as GameState;
        const result = createMacroSnapshotFromGameState(state);
        expect(result.companySharePrices).toEqual({ active: 10 });
    });
});
