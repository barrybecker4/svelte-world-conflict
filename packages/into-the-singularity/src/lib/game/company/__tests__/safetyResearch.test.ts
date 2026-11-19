import { describe, it, expect } from 'vitest';
import {
    applySafetyScoreWeeklyUpdate,
    SAFETY_SCORE_HALF_LIFE_WEEKS,
    SAFETY_SCORE_MAX,
    SAFETY_SCORE_WEEKLY_DECAY_RATE,
    SAFETY_SCORE_INCREMENT_PER_DOLLAR,
    SAFETY_INCIDENT_SEVERITY_FLOOR,
    SAFETY_INCIDENT_PROBABILITY_FLOOR,
    safetyIncidentSeverityMultiplier,
    safetyIncidentProbabilityMultiplier
} from '../safetyResearch';
import type { Company } from '#lib/game/types.js';

function makeCompany(overrides: Partial<Company> = {}): Company {
    return { id: 'c', safetyScore: 0, cumulativeSafetyResearch: 0, ...overrides } as unknown as Company;
}

describe('SAFETY_SCORE_WEEKLY_DECAY_RATE', () => {
    it('applying decay 12 times halves the score (definition of half-life)', () => {
        let score = 100;
        for (let i = 0; i < SAFETY_SCORE_HALF_LIFE_WEEKS; i++) {
            score *= 1 - SAFETY_SCORE_WEEKLY_DECAY_RATE;
        }
        expect(score).toBeCloseTo(50, 4);
    });
});

describe('applySafetyScoreWeeklyUpdate', () => {
    it('decays existing score when there is no spend (neglect bleeds away)', () => {
        const c = makeCompany({ safetyScore: 80 });
        applySafetyScoreWeeklyUpdate(c, 0);
        expect(c.safetyScore!).toBeLessThan(80);
        expect(c.safetyScore!).toBeCloseTo(80 * (1 - SAFETY_SCORE_WEEKLY_DECAY_RATE), 6);
    });

    it('accumulates score when there is positive spend', () => {
        const c = makeCompany({ safetyScore: 0 });
        applySafetyScoreWeeklyUpdate(c, 1_000_000);
        expect(c.safetyScore!).toBeGreaterThan(0);
        expect(c.safetyScore!).toBeCloseTo(1_000_000 * SAFETY_SCORE_INCREMENT_PER_DOLLAR, 6);
    });

    it('caps score at SAFETY_SCORE_MAX (100)', () => {
        const c = makeCompany({ safetyScore: 99 });
        applySafetyScoreWeeklyUpdate(c, 1_000_000_000_000);
        expect(c.safetyScore).toBe(SAFETY_SCORE_MAX);
    });

    it('reaches a stable equilibrium when spend rate matches the decay rate', () => {
        const c = makeCompany({ safetyScore: 0 });
        const equilibrium = 50;
        const weeklySpend = (equilibrium * SAFETY_SCORE_WEEKLY_DECAY_RATE) / SAFETY_SCORE_INCREMENT_PER_DOLLAR;
        for (let i = 0; i < 200; i++) {
            applySafetyScoreWeeklyUpdate(c, weeklySpend);
        }
        expect(c.safetyScore!).toBeCloseTo(equilibrium, 0);
    });

    it('half-life ≈ 12 weeks: starting at 100 with no spend reaches ~50 after 12 weeks', () => {
        const c = makeCompany({ safetyScore: 100 });
        for (let i = 0; i < 12; i++) applySafetyScoreWeeklyUpdate(c, 0);
        expect(c.safetyScore!).toBeGreaterThan(48);
        expect(c.safetyScore!).toBeLessThan(52);
    });

    it('cumulativeSafetyResearch accumulates the raw spend (lifetime ledger)', () => {
        const c = makeCompany();
        applySafetyScoreWeeklyUpdate(c, 1_000_000);
        applySafetyScoreWeeklyUpdate(c, 2_000_000);
        applySafetyScoreWeeklyUpdate(c, 0);
        expect(c.cumulativeSafetyResearch).toBe(3_000_000);
    });

    it('treats undefined / NaN safetyScore as 0', () => {
        const c1 = makeCompany({ safetyScore: undefined });
        applySafetyScoreWeeklyUpdate(c1, 1_000_000);
        expect(c1.safetyScore!).toBeGreaterThan(0);

        const c2 = makeCompany({ safetyScore: Number.NaN });
        applySafetyScoreWeeklyUpdate(c2, 1_000_000);
        expect(c2.safetyScore!).toBeGreaterThan(0);
    });

    it('treats negative spend as zero (no bonus from negative R&D)', () => {
        const c = makeCompany({ safetyScore: 50 });
        applySafetyScoreWeeklyUpdate(c, -100);
        expect(c.safetyScore!).toBeLessThan(50);
        expect(c.cumulativeSafetyResearch).toBe(0);
    });
});

describe('safetyIncidentSeverityMultiplier', () => {
    it('returns 1.0 at score 0 (no protection)', () => {
        expect(safetyIncidentSeverityMultiplier(0)).toBe(1.0);
    });
    it('returns the floor at score 100 (max protection, not invincibility)', () => {
        expect(safetyIncidentSeverityMultiplier(100)).toBeCloseTo(SAFETY_INCIDENT_SEVERITY_FLOOR, 6);
    });
    it('is monotonically non-increasing in safetyScore', () => {
        let prev = safetyIncidentSeverityMultiplier(0);
        for (let s = 5; s <= 100; s += 5) {
            const next = safetyIncidentSeverityMultiplier(s);
            expect(next).toBeLessThanOrEqual(prev);
            prev = next;
        }
    });
    it('returns 1.0 for invalid scores (NaN, negative)', () => {
        expect(safetyIncidentSeverityMultiplier(Number.NaN)).toBe(1.0);
        expect(safetyIncidentSeverityMultiplier(-50)).toBe(1.0);
    });
});

describe('safetyIncidentProbabilityMultiplier', () => {
    it('returns 1.0 at score 0', () => {
        expect(safetyIncidentProbabilityMultiplier(0)).toBe(1.0);
    });
    it('returns the floor at score 100 (companies still face baseline risk)', () => {
        expect(safetyIncidentProbabilityMultiplier(100)).toBeCloseTo(SAFETY_INCIDENT_PROBABILITY_FLOOR, 6);
    });
    it('is monotonically non-increasing in safetyScore', () => {
        let prev = safetyIncidentProbabilityMultiplier(0);
        for (let s = 5; s <= 100; s += 5) {
            const next = safetyIncidentProbabilityMultiplier(s);
            expect(next).toBeLessThanOrEqual(prev);
            prev = next;
        }
    });
});
