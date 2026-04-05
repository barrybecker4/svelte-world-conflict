import { describe, expect, it, vi } from 'vitest';
import {
    computeProgressDelta,
    computeTargetProgress,
    daysSinceLatestPrereq,
    getOrSampleEffectiveUnlockYear
} from '../techProgress';
import type { TechMilestone } from '../techTreeMilestonesTypes';
import { createMacroState } from '../../macro/__tests__/helpers/macroTestUtils';

const stubMilestone: TechMilestone = {
    id: 'test_milestone',
    name: 'Test',
    category: 'ai',
    description: '',
    prerequisites: [],
    baseUnlockYear: 2100,
    variance: 1,
    globalProgress: 50,
    effects: []
};

describe('computeTargetProgress', () => {
    it('is 100 when game year is at or past effective unlock year', () => {
        expect(computeTargetProgress(2030, 2025)).toBe(100);
        expect(computeTargetProgress(2025, 2025)).toBe(100);
    });

    it('ramps down when game year is before unlock year', () => {
        expect(computeTargetProgress(2020, 2030)).toBe(0);
        const mid = computeTargetProgress(2026, 2030);
        expect(mid).toBe(20);
        expect(mid).toBeGreaterThan(0);
        expect(mid).toBeLessThan(100);
    });
});

describe('getOrSampleEffectiveUnlockYear', () => {
    it('returns the same value on subsequent calls for the same macro', () => {
        const macro = createMacroState({});
        const m: TechMilestone = { ...stubMilestone, id: 'sample_m', variance: 2, baseUnlockYear: 2040 };
        const a = getOrSampleEffectiveUnlockYear(macro, m);
        const b = getOrSampleEffectiveUnlockYear(macro, m);
        expect(b).toBe(a);
        expect(macro.effectiveUnlockYears?.sample_m).toBe(a);
    });
});

describe('daysSinceLatestPrereq', () => {
    it('returns null when minDays gate applies but a prereq date is missing', () => {
        const milestone: TechMilestone = {
            ...stubMilestone,
            prerequisites: ['a', 'b'],
            minDaysAfterPrereq: 60
        };
        const macro = createMacroState({
            achievedMilestoneDates: { a: '2030-01-01T00:00:00.000Z' }
        });
        expect(daysSinceLatestPrereq(milestone, macro, new Date('2030-06-01'))).toBeNull();
    });
});

describe('computeProgressDelta', () => {
    it('multiplies progress delta by combined techProgressEventFactors', () => {
        const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.5);
        try {
            const macroBase = createMacroState({});
            const macroSlow = createMacroState({ techProgressEventFactors: { war: 0.4 } });

            const targetProgress = 60;
            const gameDate = new Date('2030-06-01');

            const deltaBase = computeProgressDelta(stubMilestone, macroBase, targetProgress, gameDate);
            const deltaSlow = computeProgressDelta(stubMilestone, macroSlow, targetProgress, gameDate);

            expect(deltaSlow).toBeCloseTo(deltaBase * 0.4, 10);
        } finally {
            randomSpy.mockRestore();
        }
    });

    it('zeros negative delta at 100% when minDaysAfterPrereq not satisfied and target below 100', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        const milestone: TechMilestone = {
            ...stubMilestone,
            globalProgress: 100,
            prerequisites: ['p1'],
            minDaysAfterPrereq: 90
        };
        const macro = createMacroState({
            achievedMilestoneDates: { p1: '2030-01-01T00:00:00.000Z' },
            techProgressMultiplier: { ai: 1 }
        });
        const gameDate = new Date('2030-01-15');
        const delta = computeProgressDelta(milestone, macro, 50, gameDate);
        expect(delta).toBe(0);
        vi.restoreAllMocks();
    });
});
