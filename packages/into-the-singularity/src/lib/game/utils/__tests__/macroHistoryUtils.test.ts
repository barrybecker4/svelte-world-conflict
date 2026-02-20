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
        expect(shouldRecordByGranularity(null, new Date(2025, 5, 15), false)).toBe(true);
    });

    it('returns false when values changed but within granularity window (enforces 7-day min for recent year)', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2025, 5, 1),
            indicators: snap()
        };
        expect(shouldRecordByGranularity(previous, new Date(2025, 5, 2), true)).toBe(false);
    });

    it('returns true when within recent year and 7+ days since last entry', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2025, 5, 1),
            indicators: snap()
        };
        const currentDate = new Date(2025, 5, 10); // 9 days later
        expect(shouldRecordByGranularity(previous, currentDate, false)).toBe(true);
    });

    it('returns false when within recent year and fewer than 7 days since last entry', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2025, 5, 10),
            indicators: snap()
        };
        const currentDate = new Date(2025, 5, 14); // 4 days later
        expect(shouldRecordByGranularity(previous, currentDate, false)).toBe(false);
    });

    it('returns true when older than recent year and 30+ days since last entry', () => {
        const previous: MacroHistoryEntry = {
            date: new Date(2024, 0, 1),
            indicators: snap()
        };
        const currentDate = new Date(2025, 5, 15); // well over 365 days
        expect(shouldRecordByGranularity(previous, currentDate, false)).toBe(true);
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
