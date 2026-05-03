import { describe, expect, it, vi } from 'vitest';
import { advanceGlobalTech, TECH_MILESTONES } from '../techTree';
import { minimalMacro } from '../../ai/__tests__/aiTestHelpers';
import { POLICY_QUESTIONS } from '../../policy/policyQuestionsData';
import { applyPolicyDecisionEffects } from '../../policy/policyEffects';
import { policyBranchSingularitySlownessScoreDeltaForEffect } from '../../policy/policyAntiTechScoring';
import type { PolicyEffectDescriptor, PolicyQuestion } from '../../types/policy';
import type { MacroState } from '../../types';
import { TECH_CATEGORIES } from '../techTreeMilestonesTypes';
import { updateGlobalAIPopulation } from '../../macro/runtime/aiPopulation';

type PolicyPath = 'neutral' | 'pro' | 'anti' | 'anti-gated';
type RunResult = {
    singularityDays: number;
    achievedMilestoneDates: Record<string, string>;
};

function seededRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function antiTechScoreForEffect(effect: PolicyEffectDescriptor): number {
    if (typeof effect.antiTechDrag === 'number' && Number.isFinite(effect.antiTechDrag)) {
        return Math.max(0, effect.antiTechDrag);
    }
    const base = policyBranchSingularitySlownessScoreDeltaForEffect(effect);
    if (typeof effect.antiTechWeight === 'number' && Number.isFinite(effect.antiTechWeight)) {
        return Math.max(0, base * effect.antiTechWeight);
    }
    return base;
}

function antiTechScoreForBranch(effects: PolicyEffectDescriptor[]): number {
    return effects.reduce((sum, effect) => sum + antiTechScoreForEffect(effect), 0);
}

function chooseBranchOutcome(q: PolicyQuestion, path: PolicyPath): 'yes' | 'no' {
    const yesScore = antiTechScoreForBranch(q.effectsYes);
    const noScore = antiTechScoreForBranch(q.effectsNo);
    if (path === 'anti' || path === 'anti-gated') {
        return yesScore >= noScore ? 'yes' : 'no';
    }
    if (path === 'pro') {
        return yesScore <= noScore ? 'yes' : 'no';
    }
    return Math.random() < q.baseProbability ? 'yes' : 'no';
}

function applyConsistentPolicyPath(macro: MacroState, path: PolicyPath): void {
    const chosen = new Map<string, 'yes' | 'no'>();
    const canResolve = (q: PolicyQuestion): boolean =>
        q.requirements.every(req => chosen.get(req.decisionId) === req.value);

    let progress = true;
    while (progress) {
        progress = false;
        for (const q of POLICY_QUESTIONS) {
            if (chosen.has(q.id) || !canResolve(q)) continue;
            const outcome = chooseBranchOutcome(q, path);
            applyPolicyDecisionEffects(macro, q, outcome);
            chosen.set(q.id, outcome);
            progress = true;
        }
    }
}

/**
 * Realistic in-game policy flow: each question is resolved **after** its anchoring milestone is
 * achieved (matching production `resolveOneQuestion` timing). Anti-tech votes therefore only take
 * effect once the triggering milestone has already been reached, letting early-game tech run with
 * near-default multipliers — the scenario the player reported.
 */
function applyMilestoneGatedPolicies(
    macro: MacroState,
    newlyAchievedIds: string[],
    chosen: Map<string, 'yes' | 'no'>,
    path: PolicyPath
): void {
    if (newlyAchievedIds.length === 0) return;
    const canResolve = (q: PolicyQuestion): boolean =>
        q.requirements.every(req => chosen.get(req.decisionId) === req.value);

    let progress = true;
    while (progress) {
        progress = false;
        for (const q of POLICY_QUESTIONS) {
            if (chosen.has(q.id)) continue;
            if (!macro.achievedMilestones.includes(q.milestoneId)) continue;
            if (!canResolve(q)) continue;
            const outcome = chooseBranchOutcome(q, path);
            applyPolicyDecisionEffects(macro, q, outcome);
            chosen.set(q.id, outcome);
            progress = true;
        }
    }
}

function runScenario(seed: number, path: PolicyPath): RunResult {
    const rand = seededRandom(seed);
    const randomSpy = vi.spyOn(Math, 'random').mockImplementation(() => rand());
    try {
        const start = new Date('2026-01-01T00:00:00.000Z');
        const macro = minimalMacro({
            achievedMilestones: ['advanced_llms'],
            achievedMilestoneDates: { advanced_llms: start.toISOString() },
            techProgressMultiplier: Object.fromEntries(TECH_CATEGORIES.map(category => [category, 1]))
        });
        const gated = path === 'anti-gated';
        const chosen = new Map<string, 'yes' | 'no'>();
        if (!gated) {
            applyConsistentPolicyPath(macro, path);
        } else {
            // Trigger any policies whose milestoneId is already achieved at t=0 (e.g. advanced_llms).
            applyMilestoneGatedPolicies(macro, [...macro.achievedMilestones], chosen, path);
        }
        const catalog = structuredClone(TECH_MILESTONES);
        let date = new Date(start);
        // Horizon must exceed slow-pace + high-variance seeds (incl. all-pro / all-anti completing).
        const maxDays = 112 * 365;
        let lastSeenAchievedCount = macro.achievedMilestones.length;
        for (let day = 0; day < maxDays; day++) {
            advanceGlobalTech(macro, date, catalog, day);
            // Real tick loop refreshes the AI population (and therefore aiProductivityGain) every
            // day — without this, tests diverge from production because the uncapped AI population
            // accelerator never activates. Keep it in lockstep here.
            updateGlobalAIPopulation(macro, date.getUTCFullYear());
            if (gated && macro.achievedMilestones.length > lastSeenAchievedCount) {
                const newly = macro.achievedMilestones.slice(lastSeenAchievedCount);
                lastSeenAchievedCount = macro.achievedMilestones.length;
                applyMilestoneGatedPolicies(macro, newly, chosen, path);
            }
            if (macro.achievedMilestones.includes('singularity')) {
                return {
                    singularityDays: day + 49,
                    achievedMilestoneDates: macro.achievedMilestoneDates ?? {}
                };
            }
            date = new Date(date.getTime() + 86_400_000);
        }
        return {
            singularityDays: maxDays + 49,
            achievedMilestoneDates: macro.achievedMilestoneDates ?? {}
        };
    } finally {
        randomSpy.mockRestore();
    }
}

function runToSingularityDays(seed: number, path: PolicyPath): number {
    return runScenario(seed, path).singularityDays;
}

function median(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function percentile(values: number[], p: number): number {
    if (values.length === 0) return Number.NaN;
    const sorted = [...values].sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
    return sorted[idx];
}

describe('singularity timeline balance', () => {
    it('shows broad baseline timing variance across seeded runs', { timeout: 120_000 }, () => {
        const seeds = Array.from({ length: 16 }, (_, i) => i + 1);
        const years = seeds.map(seed => runToSingularityDays(seed, 'neutral') / 365.25);
        const spreadYears = Math.max(...years) - Math.min(...years);
        expect(spreadYears).toBeGreaterThanOrEqual(4.5);
    });

    it('consistent policy trajectories produce 5+ years median pro–anti separation', { timeout: 120_000 }, () => {
        const seeds = Array.from({ length: 10 }, (_, i) => 100 + i);
        const proYears = seeds.map(seed => runToSingularityDays(seed, 'pro') / 365.25);
        const antiYears = seeds.map(seed => runToSingularityDays(seed, 'anti') / 365.25);
        const deltas = antiYears.map((year, i) => year - proYears[i]);
        expect(median(deltas)).toBeGreaterThanOrEqual(5);
        expect(antiYears.every((year, i) => year > proYears[i])).toBe(true);
    });

    it(
        'balanced (neutral) policy does not collapse singularity into the early 2030s (seed variance)',
        { timeout: 120_000 },
        () => {
            const seeds = Array.from({ length: 12 }, (_, i) => 300 + i);
            const years = seeds.map(seed => 2026 + runToSingularityDays(seed, 'neutral') / 365.25);
            expect(median(years)).toBeGreaterThanOrEqual(2038);
        }
    );

    it('robotics milestones do not cascade in a short burst', { timeout: 120_000 }, () => {
        const seeds = Array.from({ length: 10 }, (_, i) => 500 + i);
        const spanYears: number[] = [];
        for (const seed of seeds) {
            const run = runScenario(seed, 'neutral');
            const startIso = run.achievedMilestoneDates.humanoid_1_per_1000;
            const endIso = run.achievedMilestoneDates.humanoid_1_per_1;
            if (!startIso || !endIso) continue;
            const deltaDays = (new Date(endIso).getTime() - new Date(startIso).getTime()) / 86_400_000;
            spanYears.push(deltaDays / 365.25);
        }
        expect(spanYears.length).toBeGreaterThan(0);
        expect(median(spanYears)).toBeGreaterThanOrEqual(2.5);
    });

    it('anti-tech policy path has substantial post-2050 tail probability', { timeout: 120_000 }, () => {
        const seeds = Array.from({ length: 30 }, (_, i) => 900 + i);
        const antiYears = seeds.map(seed => 2026 + runToSingularityDays(seed, 'anti') / 365.25);
        const shareAfter2050 = antiYears.filter(year => year >= 2050).length / antiYears.length;
        expect(shareAfter2050).toBeGreaterThanOrEqual(0.35);
    });

    it('anti-tech policy p75 reaches 2050+', { timeout: 120_000 }, () => {
        const seeds = Array.from({ length: 30 }, (_, i) => 1100 + i);
        const antiYears = seeds.map(seed => 2026 + runToSingularityDays(seed, 'anti') / 365.25);
        expect(percentile(antiYears, 0.75)).toBeGreaterThanOrEqual(2050);
    });

    it(
        'anti-tech policy gated by milestone unlocks still reaches singularity well after 2030',
        {
            timeout: 180_000
        },
        () => {
            // Matches production resolveOneQuestion: each question only applies AFTER its anchoring
            // milestone is achieved. With every vote biased anti-tech, the median singularity year
            // should still land comfortably past the early-2030s.
            const seeds = Array.from({ length: 24 }, (_, i) => 1500 + i);
            const years = seeds.map(seed => 2026 + runToSingularityDays(seed, 'anti-gated') / 365.25);
            expect(median(years)).toBeGreaterThanOrEqual(2042);
            const before2035Share = years.filter(year => year < 2035).length / years.length;
            expect(before2035Share).toBeLessThanOrEqual(0.1);
        }
    );

    it(
        'milestone-gated anti-tech runs are meaningfully slower than neutral',
        {
            timeout: 240_000
        },
        () => {
            const seeds = Array.from({ length: 10 }, (_, i) => 1700 + i);
            const neutralYears = seeds.map(seed => 2026 + runToSingularityDays(seed, 'neutral') / 365.25);
            const antiGatedYears = seeds.map(seed => 2026 + runToSingularityDays(seed, 'anti-gated') / 365.25);
            const deltas = antiGatedYears.map((year, i) => year - neutralYears[i]);
            expect(median(deltas)).toBeGreaterThanOrEqual(1);
        }
    );
});
