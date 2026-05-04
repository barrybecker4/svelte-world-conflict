import { describe, expect, it } from 'vitest';
import { findYearAgoBaselineEntry } from '../macroYoYBaseline';
import { createMacroHistoryEntry } from './helpers/macroTestUtils';

describe('findYearAgoBaselineEntry', () => {
    it('returns null for empty history', () => {
        expect(findYearAgoBaselineEntry([], new Date('2027-06-15'))).toBeNull();
    });

    it('returns null when no entry is on or before the one-year-ago instant', () => {
        const history = [createMacroHistoryEntry(new Date('2027-01-01'))];
        expect(findYearAgoBaselineEntry(history, new Date('2027-06-15'))).toBeNull();
    });

    it('picks the latest entry with date <= one calendar year before current', () => {
        const a = createMacroHistoryEntry(new Date('2025-01-01'));
        const b = createMacroHistoryEntry(new Date('2026-01-01'));
        const c = createMacroHistoryEntry(new Date('2026-06-01'));
        const current = new Date('2027-06-15');
        const targetYearAgo = new Date(current);
        targetYearAgo.setFullYear(targetYearAgo.getFullYear() - 1);
        expect(targetYearAgo.toISOString().slice(0, 10)).toBe('2026-06-15');

        const unsorted = [c, a, b];
        expect(findYearAgoBaselineEntry(unsorted, current)?.date).toEqual(new Date('2026-06-01'));
    });

    it('handles exact boundary on target date', () => {
        const onBoundary = createMacroHistoryEntry(new Date('2026-06-15'));
        const before = createMacroHistoryEntry(new Date('2026-06-14'));
        const history = [before, onBoundary];
        const current = new Date('2027-06-15');
        expect(findYearAgoBaselineEntry(history, current)?.date).toEqual(new Date('2026-06-15'));
    });

    it('requireIndicatorField skips entries missing that indicator', () => {
        const withoutPop = createMacroHistoryEntry(new Date('2026-01-01'));
        const withPop = createMacroHistoryEntry(new Date('2025-06-01'), { globalPopulation: 7_900_000_000 });
        const current = new Date('2027-06-15');
        const picked = findYearAgoBaselineEntry([withoutPop, withPop], current, {
            requireIndicatorField: 'globalPopulation'
        });
        expect(picked?.date).toEqual(withPop.date);
    });
});
