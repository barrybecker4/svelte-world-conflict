import { describe, expect, it } from 'vitest';
import {
    median,
    percentile,
    runSingularityFullSimulationScenario,
    runSingularityTimelineScenario as runScenario,
    runSingularityTimelineToDays as runToSingularityDays,
    summarizePathRows,
    singularityResultCalendarYear
} from '$lib/game/simulation/singularityTimelineBatchSimulation';

describe('singularity timeline balance', () => {
    it('shows broad baseline timing variance across seeded runs', { timeout: 120_000 }, () => {
        const seeds = Array.from({ length: 16 }, (_, i) => i + 1);
        const years = seeds.map(seed => runToSingularityDays(seed, 'none') / 365.25);
        const spreadYears = Math.max(...years) - Math.min(...years);
        expect(spreadYears).toBeGreaterThanOrEqual(4.5);
    });

    it('fast-tech vs slow-tech policy scenarios produce 5+ years median separation', { timeout: 120_000 }, () => {
        const seeds = Array.from({ length: 10 }, (_, i) => 100 + i);
        const fastYears = seeds.map(seed => runToSingularityDays(seed, 'fast-tech') / 365.25);
        const slowYears = seeds.map(seed => runToSingularityDays(seed, 'slow-tech') / 365.25);
        const deltas = slowYears.map((year, i) => year - fastYears[i]!);
        expect(median(deltas)).toBeGreaterThanOrEqual(5);
        expect(slowYears.every((year, i) => year > fastYears[i]!)).toBe(true);
    });

    it(
        'balanced (none) scenario does not collapse singularity into the early 2030s (seed variance)',
        { timeout: 120_000 },
        () => {
            const seeds = Array.from({ length: 12 }, (_, i) => 300 + i);
            const years = seeds.map(seed => 2026 + runToSingularityDays(seed, 'none') / 365.25);
            expect(median(years)).toBeGreaterThanOrEqual(2038);
        }
    );

    it('robotics milestones do not cascade in a short burst', { timeout: 120_000 }, () => {
        const seeds = Array.from({ length: 10 }, (_, i) => 500 + i);
        const spanYears: number[] = [];
        for (const seed of seeds) {
            const run = runScenario(seed, 'none');
            const startIso = run.achievedMilestoneDates.humanoid_1_per_1000;
            const endIso = run.achievedMilestoneDates.humanoid_1_per_1;
            if (!startIso || !endIso) continue;
            const deltaDays = (new Date(endIso).getTime() - new Date(startIso).getTime()) / 86_400_000;
            spanYears.push(deltaDays / 365.25);
        }
        expect(spanYears.length).toBeGreaterThan(0);
        expect(median(spanYears)).toBeGreaterThanOrEqual(2.5);
    });

    it('slow-tech scenario has substantial post-2050 tail probability', { timeout: 120_000 }, () => {
        const seeds = Array.from({ length: 30 }, (_, i) => 900 + i);
        const slowYears = seeds.map(seed => 2026 + runToSingularityDays(seed, 'slow-tech') / 365.25);
        const shareAfter2050 = slowYears.filter(year => year >= 2050).length / slowYears.length;
        expect(shareAfter2050).toBeGreaterThanOrEqual(0.35);
    });

    it('slow-tech scenario p75 reaches 2050+', { timeout: 120_000 }, () => {
        const seeds = Array.from({ length: 30 }, (_, i) => 1100 + i);
        const slowYears = seeds.map(seed => 2026 + runToSingularityDays(seed, 'slow-tech') / 365.25);
        expect(percentile(slowYears, 0.75)).toBeGreaterThanOrEqual(2050);
    });

    it(
        'slow-tech scenario still reaches singularity well after 2030 (milestone-gated policies)',
        {
            timeout: 180_000
        },
        () => {
            const seeds = Array.from({ length: 24 }, (_, i) => 1500 + i);
            const years = seeds.map(seed => 2026 + runToSingularityDays(seed, 'slow-tech') / 365.25);
            expect(median(years)).toBeGreaterThanOrEqual(2042);
            const before2035Share = years.filter(year => year < 2035).length / years.length;
            expect(before2035Share).toBeLessThanOrEqual(0.1);
        }
    );

    it(
        'slow-tech runs are meaningfully slower than none (same seeds)',
        {
            timeout: 240_000
        },
        () => {
            const seeds = Array.from({ length: 10 }, (_, i) => 1700 + i);
            const noneYears = seeds.map(seed => 2026 + runToSingularityDays(seed, 'none') / 365.25);
            const slowTechYears = seeds.map(seed => 2026 + runToSingularityDays(seed, 'slow-tech') / 365.25);
            const deltas = slowTechYears.map((year, i) => year - noneYears[i]!);
            expect(median(deltas)).toBeGreaterThanOrEqual(1);
        }
    );

    /**
     * Policy presets only auto-resolve votes; separation must come from stacked branch effects
     * (`techPro` axis + outcome), not from hardcoded scenario multipliers. Timeline path
     * isolates that stack; full GameLoop adds wipeouts and company macro that can invert ordering.
     */
    it(
        'tech policy branches widen singularity timing more than crypto branches (timeline)',
        {
            timeout: 120_000
        },
        () => {
            const seeds = Array.from({ length: 10 }, (_, i) => 100 + i);
            const techYears = seeds.map(
                seed => (runToSingularityDays(seed, 'slow-tech') - runToSingularityDays(seed, 'fast-tech')) / 365.25
            );
            const cryptoYears = seeds.map(
                seed =>
                    Math.abs(runToSingularityDays(seed, 'anti-crypto') - runToSingularityDays(seed, 'pro-crypto')) /
                    365.25
            );
            expect(median(techYears)).toBeGreaterThanOrEqual(4);
            expect(median(techYears)).toBeGreaterThan(median(cryptoYears));
            expect(techYears.every(year => year > 0)).toBe(true);
        }
    );

    it('full sim: fast-tech and slow-tech often both reach singularity', { timeout: 600_000 }, () => {
        const seeds = Array.from({ length: 12 }, (_, i) => 200 + i);
        let bothSingularity = 0;
        for (const seed of seeds) {
            const fast = runSingularityFullSimulationScenario(seed, 'fast-tech');
            const slow = runSingularityFullSimulationScenario(seed, 'slow-tech');
            if (fast.endReason === 'singularity' && slow.endReason === 'singularity') bothSingularity++;
        }
        expect(bothSingularity).toBeGreaterThanOrEqual(6);
    });

    it('summarizePathRows aligns with naive medians per scenario', () => {
        const rows = [
            { scenario: 'none' as const, singularityDays: 100 },
            { scenario: 'none' as const, singularityDays: 200 },
            { scenario: 'fast-tech' as const, singularityDays: 120 }
        ];
        const s = summarizePathRows(rows);
        expect(s.get('none')!.n).toBe(2);
        expect(s.get('none')!.medianDays).toBe(150);
        expect(s.get('fast-tech')!.n).toBe(1);
        expect(singularityResultCalendarYear({ singularityDays: 365.25 })).toBeGreaterThan(2026.99);
        expect(singularityResultCalendarYear({ singularityDays: 365.25 })).toBeLessThan(2028);
    });
});
