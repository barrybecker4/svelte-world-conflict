import { describe, expect, it, vi } from 'vitest';
import {
    combinedTechProgressEventFactor,
    computeGlobalTechImpulseForCategory,
    computeMilestoneProgressDelta,
    countMajorGlobalTechAchievementsInCalendarMonth,
    daysSinceLatestPrereq,
    earthboundSpacePolicyProgressMultiplier,
    effectiveGlobalProgressEarliestSimulationDay,
    effectiveMinDaysAfterPrereq,
    milestoneIdCountsTowardMonthlyMajorGlobalCap,
    monthlyMajorGlobalTechUnlockAllows,
    simulationDayIndexFromStart
} from '../techProgress';
import type { MacroState, PolicyDecision } from '../../types';
import type { TechMilestone } from '../techTreeMilestonesTypes';
import { createMacroState } from '../../macro/__tests__/helpers/macroTestUtils';

/** Minimal `PolicyDecision` for macro tests that only read `outcome`. */
function decisionStub(outcome: 'yes' | 'no', questionId: string): PolicyDecision {
    return {
        questionId,
        outcome,
        effectiveProbability: 0.5,
        resolvedAt: new Date('2030-01-01'),
        votes: {}
    };
}

const stubMilestone: TechMilestone = {
    id: 'test_milestone',
    name: 'Test',
    category: 'ai',
    description: '',
    prerequisites: [],
    difficulty: 40,
    displayOrder: 0,
    licenseTier: 2,
    globalProgress: 50,
    effects: []
};

describe('simulationDayIndexFromStart', () => {
    it('returns 0 when gameDate equals startDate even if many ticks ran in reality', () => {
        const t = new Date('2030-06-01T12:00:00.000Z');
        expect(simulationDayIndexFromStart(t, new Date(t.getTime()))).toBe(0);
    });

    it('counts whole days between start and game date', () => {
        const start = new Date('2030-01-01T00:00:00.000Z');
        const game = new Date('2030-01-05T00:00:00.000Z');
        expect(simulationDayIndexFromStart(start, game)).toBe(4);
    });
});

describe('computeGlobalTechImpulseForCategory', () => {
    it('returns finite positive impulse when politicalStability and regulatoryEnvironment are missing', () => {
        const base = createMacroState({});
        const stripped = {
            ...base,
            politicalStability: undefined,
            regulatoryEnvironment: undefined
        } as unknown as MacroState;
        const impulse = computeGlobalTechImpulseForCategory(stripped, 'ai');
        expect(Number.isFinite(impulse)).toBe(true);
        expect(impulse).toBeGreaterThan(0);
    });

    it('increases with higher gdpGrowthRate', () => {
        const low = createMacroState({ gdpGrowthRate: 0.01 });
        const high = createMacroState({ gdpGrowthRate: 0.05 });
        expect(computeGlobalTechImpulseForCategory(high, 'ai')).toBeGreaterThan(
            computeGlobalTechImpulseForCategory(low, 'ai')
        );
    });

    it('keeps positive tech impulse when gdpGrowthRate is deeply negative (GDP factor floor)', () => {
        const depressed = createMacroState({ gdpGrowthRate: -0.08 });
        expect(computeGlobalTechImpulseForCategory(depressed, 'ai')).toBeGreaterThan(0);
    });

    it('increases with aiProductivityGain', () => {
        const base = createMacroState({ aiProductivityGain: 0 });
        const boosted = createMacroState({ aiProductivityGain: 0.5 });
        expect(computeGlobalTechImpulseForCategory(boosted, 'robotics')).toBeGreaterThan(
            computeGlobalTechImpulseForCategory(base, 'robotics')
        );
    });

    it('increases with achieved global milestone count (cumulative tech momentum)', () => {
        const early = createMacroState({ achievedMilestones: [] });
        const late = createMacroState({
            achievedMilestones: Array.from({ length: 45 }, (_, i) => `momentum_pad_${i}`)
        });
        expect(computeGlobalTechImpulseForCategory(late, 'ai')).toBeGreaterThan(
            computeGlobalTechImpulseForCategory(early, 'ai') * 2.5
        );
    });

    it('applies early-game impulse ramp: few achievements yield lower impulse than mid-game', () => {
        const few = createMacroState({ achievedMilestones: ['a', 'b', 'c'] });
        const mid = createMacroState({
            achievedMilestones: Array.from({ length: 25 }, (_, i) => `pad_${i}`)
        });
        expect(computeGlobalTechImpulseForCategory(mid, 'ai')).toBeGreaterThan(
            computeGlobalTechImpulseForCategory(few, 'ai') * 1.2
        );
    });

    it('does not vary impulse by regulatory or TAM across categories', () => {
        const macro = createMacroState({
            regulatoryEnvironment: {
                ai_ml: 0.95,
                semiconductors: 0.9,
                consumer_tech: 0.9,
                energy: 0.15,
                finance: 0.5,
                biotech: 0.5,
                robotics: 0.7,
                defense: 0.5
            },
            industryTAMModifiers: {
                ai_ml: 1.35,
                semiconductors: 1.2,
                consumer_tech: 1.2,
                energy: 0.55,
                finance: 1,
                biotech: 1,
                robotics: 1,
                defense: 1
            }
        });
        expect(computeGlobalTechImpulseForCategory(macro, 'ai')).toBe(
            computeGlobalTechImpulseForCategory(macro, 'energy')
        );
    });
});

describe('combinedTechProgressEventFactor', () => {
    it('uses geometric mean so several moderate penalties do not multiply toward zero', () => {
        const macro = createMacroState({
            techProgressEventFactors: { a: 0.5, b: 0.5, c: 0.5 }
        });
        expect(combinedTechProgressEventFactor(macro)).toBeCloseTo(0.5, 10);
    });

    it('matches a single modifier when only one is active', () => {
        const macro = createMacroState({ techProgressEventFactors: { war: 0.4 } });
        expect(combinedTechProgressEventFactor(macro)).toBeCloseTo(0.4, 10);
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

describe('earthboundSpacePolicyProgressMultiplier', () => {
    const bundleDecisions = new Map<string, PolicyDecision>([
        ['tech_read_thoughts', decisionStub('no', 'tech_read_thoughts')],
        ['energy_limits', decisionStub('yes', 'energy_limits')],
        ['planetary_governance', decisionStub('yes', 'planetary_governance')],
        ['terraforming', decisionStub('no', 'terraforming')],
        ['human_sanctity', decisionStub('no', 'human_sanctity')],
        ['celestial_ownership', decisionStub('no', 'celestial_ownership')],
        ['broadcast_presence', decisionStub('no', 'broadcast_presence')]
    ]);

    it('returns 1 when any policy in the bundle does not match', () => {
        const macro = createMacroState({
            policyDecisions: new Map([['energy_limits', decisionStub('no', 'energy_limits')]])
        });
        const space: TechMilestone = { ...stubMilestone, category: 'space', displayOrder: 7 };
        expect(earthboundSpacePolicyProgressMultiplier(macro, space)).toBe(1);
    });

    it('returns 1 for non-space milestones even when the bundle matches', () => {
        const macro = createMacroState({ policyDecisions: new Map(bundleDecisions) });
        expect(earthboundSpacePolicyProgressMultiplier(macro, stubMilestone)).toBe(1);
    });

    it('slows later space milestones more than earlier ones when the full bundle matches', () => {
        const macro = createMacroState({ policyDecisions: bundleDecisions });
        const early: TechMilestone = { ...stubMilestone, category: 'space', displayOrder: 0 };
        const late: TechMilestone = { ...stubMilestone, category: 'space', displayOrder: 7 };
        const mEarly = earthboundSpacePolicyProgressMultiplier(macro, early);
        const mLate = earthboundSpacePolicyProgressMultiplier(macro, late);
        expect(mEarly).toBe(1);
        expect(mLate).toBeLessThan(mEarly);
        expect(mLate).toBeCloseTo(0.405, 10);
    });

    it('scales computeMilestoneProgressDelta for space by the bundle multiplier', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        try {
            const macroBase = createMacroState({});
            const macroBundle = createMacroState({ policyDecisions: bundleDecisions });
            const gameDate = new Date('2030-06-01');
            const spaceLate: TechMilestone = {
                ...stubMilestone,
                category: 'space',
                displayOrder: 7,
                difficulty: 40
            };
            const damp = 0.05;
            const deltaBase = computeMilestoneProgressDelta(
                spaceLate,
                macroBase,
                gameDate,
                Number.POSITIVE_INFINITY,
                damp
            );
            const deltaBundle = computeMilestoneProgressDelta(
                spaceLate,
                macroBundle,
                gameDate,
                Number.POSITIVE_INFINITY,
                damp
            );
            expect(deltaBundle).toBeCloseTo(
                deltaBase * earthboundSpacePolicyProgressMultiplier(macroBundle, spaceLate),
                10
            );
        } finally {
            vi.restoreAllMocks();
        }
    });
});

describe('computeMilestoneProgressDelta', () => {
    it('multiplies progress delta by combined techProgressEventFactors', () => {
        const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.5);
        try {
            const macroBase = createMacroState({});
            const macroSlow = createMacroState({ techProgressEventFactors: { war: 0.4 } });
            const gameDate = new Date('2030-06-01');

            const damp = 0.05;
            const deltaBase = computeMilestoneProgressDelta(
                stubMilestone,
                macroBase,
                gameDate,
                Number.POSITIVE_INFINITY,
                damp
            );
            const deltaSlow = computeMilestoneProgressDelta(
                stubMilestone,
                macroSlow,
                gameDate,
                Number.POSITIVE_INFINITY,
                damp
            );

            expect(deltaSlow).toBeCloseTo(deltaBase * 0.4, 10);
        } finally {
            randomSpy.mockRestore();
        }
    });

    it('zeros negative delta at 100% when minDaysAfterPrereq not satisfied', () => {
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
        const delta = computeMilestoneProgressDelta(milestone, macro, gameDate);
        expect(delta).toBe(0);
        vi.restoreAllMocks();
    });

    it('is lower for higher milestone difficulty given the same macro', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        const macro = createMacroState({});
        const easy: TechMilestone = { ...stubMilestone, difficulty: 20 };
        const hard: TechMilestone = { ...stubMilestone, difficulty: 80 };
        const gameDate = new Date('2030-06-01');
        const damp = 0.05;
        expect(
            computeMilestoneProgressDelta(easy, macro, gameDate, Number.POSITIVE_INFINITY, damp)
        ).toBeGreaterThan(
            computeMilestoneProgressDelta(hard, macro, gameDate, Number.POSITIVE_INFINITY, damp)
        );
        vi.restoreAllMocks();
    });

    it('returns 0 until globalProgressEarliestSimulationDay is reached', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        const macro = createMacroState({});
        const gated: TechMilestone = {
            ...stubMilestone,
            globalProgressEarliestSimulationDay: 100
        };
        const gameDate = new Date('2030-06-01');
        expect(computeMilestoneProgressDelta(gated, macro, gameDate, 50)).toBe(0);
        expect(computeMilestoneProgressDelta(gated, macro, gameDate, 100)).toBeGreaterThan(0);
        vi.restoreAllMocks();
    });

    it('keeps daily jitter from swamping tiny base progress on high-difficulty milestones', () => {
        const macro = createMacroState({
            techProgressMultiplier: { energy: 0.5 }
        });
        const hard: TechMilestone = {
            ...stubMilestone,
            category: 'energy',
            difficulty: 30,
            globalProgress: 10
        };
        const gameDate = new Date('2030-06-01');
        vi.spyOn(Math, 'random').mockReturnValue(0);
        expect(computeMilestoneProgressDelta(hard, macro, gameDate)).toBeGreaterThan(0);
        vi.spyOn(Math, 'random').mockReturnValue(0.999999);
        expect(computeMilestoneProgressDelta(hard, macro, gameDate)).toBeGreaterThan(0);
        vi.restoreAllMocks();
    });
});

describe('monthly major global tech cap', () => {
    it('does not count advanced_llms toward the monthly cap', () => {
        expect(milestoneIdCountsTowardMonthlyMajorGlobalCap('advanced_llms')).toBe(false);
        expect(milestoneIdCountsTowardMonthlyMajorGlobalCap('fusion_net_gain')).toBe(true);
    });

    it('counts major achievements in the same UTC calendar month as gameDate', () => {
        const macro = {
            achievedMilestones: ['m1', 'm2'],
            achievedMilestoneDates: {
                m1: '2028-03-15T12:00:00.000Z',
                m2: '2028-03-20T00:00:00.000Z'
            }
        } as unknown as MacroState;
        expect(countMajorGlobalTechAchievementsInCalendarMonth(macro, new Date('2028-03-01T00:00:00.000Z'))).toBe(2);
        expect(countMajorGlobalTechAchievementsInCalendarMonth(macro, new Date('2028-04-01T00:00:00.000Z'))).toBe(0);
    });

    it('monthlyMajorGlobalTechUnlockAllows is false when one major already achieved this month', () => {
        const m1Iso = '2028-03-10T00:00:00.000Z';
        const macro = {
            achievedMilestones: ['m1'],
            achievedMilestoneDates: { m1: m1Iso }
        } as unknown as MacroState;
        expect(monthlyMajorGlobalTechUnlockAllows(macro, 'm2', new Date('2028-03-15T00:00:00.000Z'))).toBe(false);
        expect(monthlyMajorGlobalTechUnlockAllows(macro, 'm2', new Date('2028-04-01T00:00:00.000Z'))).toBe(false);
        expect(monthlyMajorGlobalTechUnlockAllows(macro, 'm2', new Date('2028-06-15T00:00:00.000Z'))).toBe(true);
    });
});

describe('effectiveMinDaysAfterPrereq / effectiveGlobalProgressEarliestSimulationDay', () => {
    it('shortens long min-days waits as more milestones are achieved', () => {
        const m: TechMilestone = {
            ...stubMilestone,
            prerequisites: ['advanced_llms'],
            minDaysAfterPrereq: 365
        };
        const early = createMacroState({ achievedMilestones: [] });
        const late = createMacroState({
            achievedMilestones: Array.from({ length: 40 }, (_, i) => `pad_${i}`)
        });
        expect(effectiveMinDaysAfterPrereq(m, early)).toBe(365);
        expect(effectiveMinDaysAfterPrereq(m, late)).toBeLessThan(220);
        expect(effectiveMinDaysAfterPrereq(m, late)).toBeGreaterThanOrEqual(28);
    });

    it('does not shrink small simulation-day gates (avoids same-tick collapse with new achievements)', () => {
        const m: TechMilestone = {
            ...stubMilestone,
            globalProgressEarliestSimulationDay: 4
        };
        const macro = createMacroState({
            achievedMilestones: ['advanced_llms', 'm1', 'm2']
        });
        expect(effectiveGlobalProgressEarliestSimulationDay(m, macro)).toBe(4);
    });

    it('softens large simulation-day gates when many milestones exist', () => {
        const m: TechMilestone = {
            ...stubMilestone,
            globalProgressEarliestSimulationDay: 490
        };
        const macro = createMacroState({
            achievedMilestones: Array.from({ length: 50 }, (_, i) => `pad_${i}`)
        });
        // Large tick gates shrink with milestone count (reduction per milestone capped at 340 total).
        expect(effectiveGlobalProgressEarliestSimulationDay(m, macro)).toBeLessThan(250);
    });
});
