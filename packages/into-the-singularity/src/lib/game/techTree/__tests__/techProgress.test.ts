import { describe, expect, it, vi } from 'vitest';
import {
    combinedTechProgressEventFactor,
    computeExpectedDailyGlobalProgressPercent,
    computeGlobalTechImpulseForCategory,
    computeMilestoneProgressDelta,
    countMajorGlobalTechAchievementsInCalendarMonth,
    daysSinceLatestPrereq,
    earthboundSpacePolicyProgressMultiplier,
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
        expect(computeMilestoneProgressDelta(easy, macro, gameDate, Number.POSITIVE_INFINITY, damp)).toBeGreaterThan(
            computeMilestoneProgressDelta(hard, macro, gameDate, Number.POSITIVE_INFINITY, damp)
        );
        vi.restoreAllMocks();
    });

    it('scales expected daily global progress by globalTechProgressPolicyMultiplier (no RNG jitter)', () => {
        // Keep difficulty high enough that daily progress stays under the daily cap so the
        // policy multiplier is observable rather than both sides clamping to the same ceiling.
        const highDifficultyMilestone: TechMilestone = { ...stubMilestone, difficulty: 800 };
        const base = createMacroState({
            globalTechProgressPolicyMultiplier: 1,
            techProgressMultiplier: { ai: 1 }
        });
        const boosted = createMacroState({
            globalTechProgressPolicyMultiplier: 1.2,
            techProgressMultiplier: { ai: 1 }
        });
        const gameDate = new Date('2030-06-01');
        const e0 = computeExpectedDailyGlobalProgressPercent(
            highDifficultyMilestone,
            base,
            gameDate,
            Number.POSITIVE_INFINITY,
            1
        );
        const e1 = computeExpectedDailyGlobalProgressPercent(
            highDifficultyMilestone,
            boosted,
            gameDate,
            Number.POSITIVE_INFINITY,
            1
        );
        expect(e0).toBeGreaterThan(0);
        expect(e0).toBeLessThan(0.175);
        expect(e1).toBeCloseTo(e0 * 1.2, 5);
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

    it('monthlyMajorGlobalTechUnlockAllows enforces month cap and cooldown before next unlock', () => {
        const m1Iso = '2028-03-10T00:00:00.000Z';
        const macro = {
            achievedMilestones: ['m1', 'm0'],
            achievedMilestoneDates: {
                m1: m1Iso,
                m0: '2028-03-01T00:00:00.000Z'
            }
        } as unknown as MacroState;
        // Already 2 majors this month at the neutral cap of 2.
        expect(monthlyMajorGlobalTechUnlockAllows(macro, 'm2', new Date('2028-03-25T00:00:00.000Z'), 0)).toBe(false);
        // Cooldown from latest major (Mar 10) still blocks a few days later.
        const aprilMacro = {
            achievedMilestones: ['m1'],
            achievedMilestoneDates: { m1: m1Iso }
        } as unknown as MacroState;
        expect(monthlyMajorGlobalTechUnlockAllows(aprilMacro, 'm2', new Date('2028-03-18T00:00:00.000Z'), 0)).toBe(
            false
        );
        expect(monthlyMajorGlobalTechUnlockAllows(aprilMacro, 'm2', new Date('2028-04-01T00:00:00.000Z'), 0)).toBe(
            true
        );
    });

    it('raises monthly major cap under backlog pressure', () => {
        const macro = {
            achievedMilestones: ['m1', 'm0'],
            achievedMilestoneDates: {
                m1: '2028-03-18T00:00:00.000Z',
                m0: '2028-03-05T00:00:00.000Z'
            }
        } as unknown as MacroState;
        // Cap stays at 2 without backlog, so a third March unlock is blocked.
        expect(monthlyMajorGlobalTechUnlockAllows(macro, 'm3', new Date('2028-03-30T00:00:00.000Z'), 0)).toBe(false);
        // Heavy backlog opens a third monthly slot once cooldown from the latest major is satisfied.
        expect(monthlyMajorGlobalTechUnlockAllows(macro, 'm3', new Date('2028-03-30T00:00:00.000Z'), 6)).toBe(true);
    });

    /**
     * The player reported unlocking the full tech tree by 2030 despite voting anti-tech on every
     * policy question. Backlog pressure was doubling the monthly unlock cap and collapsing the
     * cooldown to ~18 days regardless of policy, which masked anti-tech choices. Lock in that
     * restrictive climates prevent the backlog-driven acceleration.
     */
    it('keeps monthly major cap at 1/month under anti-tech climate even with heavy backlog', () => {
        const macro = {
            achievedMilestones: ['m1'],
            achievedMilestoneDates: { m1: '2028-03-03T00:00:00.000Z' },
            techProgressMultiplier: Object.fromEntries(
                ['ai', 'robotics', 'energy', 'materials', 'biotech', 'neurotech', 'quantum', 'space'].map(c => [c, 0.3])
            ),
            fearIndex: 65,
            politicalStability: 0.35,
            gdpGrowthRate: -0.005
        } as unknown as MacroState;
        expect(monthlyMajorGlobalTechUnlockAllows(macro, 'm3', new Date('2028-03-30T00:00:00.000Z'), 12)).toBe(false);
        expect(monthlyMajorGlobalTechUnlockAllows(macro, 'm3', new Date('2028-03-30T00:00:00.000Z'), 12)).toBe(false);
    });

    it('anti-tech climate stretches cooldown beyond backlog floor', () => {
        // Anti-tech keeps a harder cooldown floor even when backlog would otherwise accelerate unlocks.
        const antiTech = {
            achievedMilestones: ['m1'],
            achievedMilestoneDates: { m1: '2028-03-03T00:00:00.000Z' },
            techProgressMultiplier: Object.fromEntries(
                ['ai', 'robotics', 'energy', 'materials', 'biotech', 'neurotech', 'quantum', 'space'].map(c => [c, 0.3])
            ),
            fearIndex: 65,
            politicalStability: 0.35,
            gdpGrowthRate: -0.005
        } as unknown as MacroState;
        // 25 days after last unlock with backlog=12: anti-tech should still block; pro-tech should allow.
        expect(monthlyMajorGlobalTechUnlockAllows(antiTech, 'm3', new Date('2028-03-28T00:00:00.000Z'), 12)).toBe(
            false
        );
        const proTech = {
            ...antiTech,
            techProgressMultiplier: Object.fromEntries(
                ['ai', 'robotics', 'energy', 'materials', 'biotech', 'neurotech', 'quantum', 'space'].map(c => [c, 1.4])
            ),
            fearIndex: 25,
            politicalStability: 0.75,
            gdpGrowthRate: 0.03
        } as unknown as MacroState;
        expect(monthlyMajorGlobalTechUnlockAllows(proTech, 'm3', new Date('2028-03-28T00:00:00.000Z'), 12)).toBe(true);
    });
});

describe('effectiveMinDaysAfterPrereq', () => {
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
        expect(effectiveMinDaysAfterPrereq(m, early)).toBe(110);
        expect(effectiveMinDaysAfterPrereq(m, late)).toBeLessThanOrEqual(80);
        expect(effectiveMinDaysAfterPrereq(m, late)).toBeGreaterThanOrEqual(14);
    });

    it('applies additional min-days relaxation when many milestones are blocked at 100%', () => {
        const m: TechMilestone = {
            ...stubMilestone,
            prerequisites: ['advanced_llms'],
            minDaysAfterPrereq: 120,
            difficulty: 34
        };
        const macro = createMacroState({
            achievedMilestones: Array.from({ length: 22 }, (_, i) => `pad_${i}`)
        });
        const base = effectiveMinDaysAfterPrereq(m, macro, 0);
        const pressured = effectiveMinDaysAfterPrereq(m, macro, 7);
        expect(pressured).toBeLessThan(base);
        expect(pressured).toBeGreaterThanOrEqual(14);
    });
});
