import { describe, it, expect } from 'vitest';
import type { Company, GameState } from '#lib/game/types.js';
import {
    applyIndustrySafetyRegulatoryDrift,
    computeIndustrySafetyAverages,
    safetyDriftForAverage,
    INDUSTRY_SAFETY_REGULATORY_DRIFT_CAP,
    INDUSTRY_SAFETY_REGULATORY_DRIFT_CENTER
} from '../lifecycle/industrySafetyRegulatoryDrift';

function makeCompany(
    id: string,
    industry: Company['industry'],
    safetyScore: number,
    status: Company['status'] = 'active'
): Company {
    return { id, industry, safetyScore, status, founderId: id, name: id } as unknown as Company;
}

function makeState(companies: Company[], regEnv: Record<string, number>): GameState {
    const map = new Map<string, Company>();
    for (const c of companies) map.set(c.id, c);
    return {
        companies: map,
        macro: {
            regulatoryEnvironment: { ...regEnv }
        }
    } as unknown as GameState;
}

describe('safetyDriftForAverage', () => {
    it('returns 0 at the center safety value', () => {
        expect(safetyDriftForAverage(INDUSTRY_SAFETY_REGULATORY_DRIFT_CENTER)).toBeCloseTo(0, 6);
    });
    it('returns positive (tighter) drift below center (low industry safety)', () => {
        expect(safetyDriftForAverage(0)).toBeGreaterThan(0);
    });
    it('returns negative (looser) drift above center (high industry safety)', () => {
        expect(safetyDriftForAverage(70)).toBeLessThan(0);
    });
    it('clamps drift magnitude at the cap on both sides', () => {
        expect(safetyDriftForAverage(-9999)).toBe(INDUSTRY_SAFETY_REGULATORY_DRIFT_CAP);
        expect(safetyDriftForAverage(9999)).toBe(-INDUSTRY_SAFETY_REGULATORY_DRIFT_CAP);
    });
});

describe('computeIndustrySafetyAverages', () => {
    it('averages active companies per industry', () => {
        const state = makeState(
            [makeCompany('a', 'ai_ml', 30), makeCompany('b', 'ai_ml', 70), makeCompany('c', 'biotech', 50)],
            { ai_ml: 0.5, biotech: 0.5 }
        );
        const { averages } = computeIndustrySafetyAverages(state);
        expect(averages.get('ai_ml' as Company['industry'])).toBe(50);
        expect(averages.get('biotech' as Company['industry'])).toBe(50);
    });

    it('skips bankrupt companies', () => {
        const state = makeState([makeCompany('a', 'ai_ml', 30), makeCompany('b', 'ai_ml', 70, 'bankrupt')], {
            ai_ml: 0.5
        });
        const { averages } = computeIndustrySafetyAverages(state);
        expect(averages.get('ai_ml' as Company['industry'])).toBe(30);
    });

    it('treats missing safetyScore as 0', () => {
        const c1 = { id: 'x', industry: 'ai_ml', status: 'active' } as unknown as Company;
        const state = makeState([c1], { ai_ml: 0.5 });
        const { averages } = computeIndustrySafetyAverages(state);
        expect(averages.get('ai_ml' as Company['industry'])).toBe(0);
    });
});

describe('applyIndustrySafetyRegulatoryDrift', () => {
    it('tightens regulation when industry safety is low (below center)', () => {
        const state = makeState([makeCompany('a', 'ai_ml', 0)], { ai_ml: 0.5 });
        const before = state.macro!.regulatoryEnvironment.ai_ml;
        applyIndustrySafetyRegulatoryDrift(state);
        expect(state.macro!.regulatoryEnvironment.ai_ml).toBeGreaterThan(before);
    });

    it('loosens regulation when industry safety is high (above center)', () => {
        const state = makeState([makeCompany('a', 'ai_ml', 100)], { ai_ml: 0.5 });
        const before = state.macro!.regulatoryEnvironment.ai_ml;
        applyIndustrySafetyRegulatoryDrift(state);
        expect(state.macro!.regulatoryEnvironment.ai_ml).toBeLessThan(before);
    });

    it('clamps regulatoryEnvironment to [0, 1]', () => {
        const stateLow = makeState([makeCompany('a', 'ai_ml', 100)], { ai_ml: 0.001 });
        applyIndustrySafetyRegulatoryDrift(stateLow);
        expect(stateLow.macro!.regulatoryEnvironment.ai_ml).toBeGreaterThanOrEqual(0);

        const stateHigh = makeState([makeCompany('a', 'ai_ml', 0)], { ai_ml: 0.999 });
        applyIndustrySafetyRegulatoryDrift(stateHigh);
        expect(stateHigh.macro!.regulatoryEnvironment.ai_ml).toBeLessThanOrEqual(1);
    });

    it('skips industries not in regulatoryEnvironment (does not invent regulation)', () => {
        const state = makeState([makeCompany('a', 'ai_ml', 50)], { biotech: 0.5 });
        applyIndustrySafetyRegulatoryDrift(state);
        expect(state.macro!.regulatoryEnvironment.ai_ml).toBeUndefined();
        expect(state.macro!.regulatoryEnvironment.biotech).toBe(0.5);
    });

    it('returns per-industry diagnostic results', () => {
        const state = makeState([makeCompany('a', 'ai_ml', 100), makeCompany('b', 'biotech', 0)], {
            ai_ml: 0.5,
            biotech: 0.5
        });
        const results = applyIndustrySafetyRegulatoryDrift(state);
        expect(results).toHaveLength(2);
        const ai = results.find(r => r.industry === 'ai_ml')!;
        const bio = results.find(r => r.industry === 'biotech')!;
        expect(ai.drift).toBeLessThan(0);
        expect(bio.drift).toBeGreaterThan(0);
    });

    it('industry-aggregate effect: many low-safety companies pull regulation up regardless of any single safe outlier', () => {
        const state = makeState(
            [
                makeCompany('a', 'ai_ml', 0),
                makeCompany('b', 'ai_ml', 0),
                makeCompany('c', 'ai_ml', 0),
                makeCompany('d', 'ai_ml', 100)
            ],
            { ai_ml: 0.5 }
        );
        const before = state.macro!.regulatoryEnvironment.ai_ml;
        applyIndustrySafetyRegulatoryDrift(state);
        expect(state.macro!.regulatoryEnvironment.ai_ml).toBeGreaterThan(before);
    });
});
