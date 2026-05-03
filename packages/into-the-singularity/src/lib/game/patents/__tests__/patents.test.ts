import { describe, it, expect } from 'vitest';
import {
    applyRDToPatents,
    getPatentsForIndustry,
    getNextPatentForCompany,
    getPatentProgressGameAgeMultiplier
} from '../patents';
import {
    PATENT_PROGRESS_FACTOR,
    PATENT_PROGRESS_MULTIPLIER_BY_CATALOG_INDEX,
    PATENT_MAX_WEEKLY_PROGRESS_PERCENT,
    PATENT_EARLY_ERA_START_MULTIPLIER,
    PATENT_EARLY_ERA_RAMP_YEARS,
    PATENT_WEEKLY_RNG_EFFICIENCY_MIN,
    PATENT_WEEKLY_RNG_EFFICIENCY_MAX
} from '../../constants/gameConstants';

/** In-game dates far enough after start that the early-era ramp is fully at 1.0. */
function patentRdContextFullPace() {
    const gameStartDate = new Date(2000, 0, 1);
    const currentDate = new Date(
        gameStartDate.getTime() + (PATENT_EARLY_ERA_RAMP_YEARS + 1) * 365.25 * 24 * 60 * 60 * 1000
    );
    return { currentDate, gameStartDate };
}

function companyWithTechState(overrides: {
    industry?: 'ai_ml' | 'robotics';
    unlockedPatents?: string[];
    patentProgress?: Map<string, number>;
    rdEfficiency?: number;
}) {
    const industry = overrides.industry ?? 'ai_ml';
    const unlockedPatents = overrides.unlockedPatents ?? [];
    const patentProgress = overrides.patentProgress ?? new Map();
    const rdEfficiency = overrides.rdEfficiency ?? 1;
    return {
        industry,
        techState: { unlockedPatents, patentProgress, rdEfficiency }
    };
}

describe('getPatentsForIndustry', () => {
    it('returns patents for ai_ml industry', () => {
        const patents = getPatentsForIndustry('ai_ml');
        expect(patents.length).toBeGreaterThan(0);
        expect(patents.every(p => p.industry === 'ai_ml')).toBe(true);
    });

    it('returns patents for robotics industry', () => {
        const patents = getPatentsForIndustry('robotics');
        expect(patents.length).toBeGreaterThan(0);
        expect(patents.every(p => p.industry === 'robotics')).toBe(true);
    });
});

describe('getNextPatentForCompany', () => {
    it('returns first patent when none unlocked', () => {
        const company = companyWithTechState({ industry: 'ai_ml' });
        const next = getNextPatentForCompany(company);
        expect(next).toBeDefined();
        expect(next?.id).toBe(getPatentsForIndustry('ai_ml')[0]?.id);
    });

    it('returns undefined when all patents unlocked for industry', () => {
        const patents = getPatentsForIndustry('ai_ml');
        const allIds = patents.map(p => p.id);
        const company = companyWithTechState({ unlockedPatents: allIds });
        const next = getNextPatentForCompany(company);
        expect(next).toBeUndefined();
    });

    it('returns next in sequence after first unlocked', () => {
        const patents = getPatentsForIndustry('ai_ml');
        const firstId = patents[0]?.id;
        const company = companyWithTechState({
            industry: 'ai_ml',
            unlockedPatents: firstId ? [firstId] : []
        });
        const next = getNextPatentForCompany(company);
        expect(next?.id).toBe(patents[1]?.id);
    });
});

describe('applyRDToPatents', () => {
    it('returns undefined when no next patent', () => {
        const patents = getPatentsForIndustry('ai_ml');
        const allIds = patents.map(p => p.id);
        const company = companyWithTechState({ unlockedPatents: allIds });
        const result = applyRDToPatents(company, 1_000_000, 10_000_000);
        expect(result).toBeUndefined();
    });

    it('accumulates progress without unlocking until 100%', () => {
        const company = companyWithTechState({ industry: 'ai_ml' });
        const costPerPatent = 10_000_000;
        const rdSpend = costPerPatent * 0.5 * 0.1;
        const result = applyRDToPatents(company, rdSpend, costPerPatent);
        expect(result).toBeUndefined();
        const next = getNextPatentForCompany(company);
        const progress = company.techState.patentProgress.get(next!.id);
        expect(progress).toBeGreaterThan(0);
        expect(progress).toBeLessThan(100);
    });

    it('unlocks patent at 100% and returns it', () => {
        const company = companyWithTechState({ industry: 'ai_ml' });
        const costPerPatent = 10_000_000;
        const pace0 = PATENT_PROGRESS_MULTIPLIER_BY_CATALOG_INDEX[0]!;
        const progressPerSpend = (1 / costPerPatent) * 1 * 100 * PATENT_PROGRESS_FACTOR * pace0;
        const rdSpendForFull = 100 / progressPerSpend;
        const ctx = patentRdContextFullPace();

        let result: ReturnType<typeof applyRDToPatents> = undefined;
        for (let w = 0; w < 200; w++) {
            result = applyRDToPatents(company, rdSpendForFull, costPerPatent, ctx);
            if (result) break;
        }

        expect(result).toBeDefined();
        expect(result?.id).toBe(getPatentsForIndustry('ai_ml')[0]?.id);
        expect(company.techState.unlockedPatents).toContain(result!.id);
        expect(company.techState.patentProgress.has(result!.id)).toBe(false);
    });

    it('mutates state: adds to unlockedPatents and clears progress on unlock', () => {
        const company = companyWithTechState({ industry: 'ai_ml' });
        const firstId = getPatentsForIndustry('ai_ml')[0]?.id;
        const costPerPatent = 10_000_000;
        const pace0 = PATENT_PROGRESS_MULTIPLIER_BY_CATALOG_INDEX[0]!;
        const progressPerSpend = (1 / costPerPatent) * 1 * 100 * PATENT_PROGRESS_FACTOR * pace0;
        const rdSpendForFull = 100 / progressPerSpend;
        const ctx = patentRdContextFullPace();

        for (let w = 0; w < 200; w++) {
            if (applyRDToPatents(company, rdSpendForFull, costPerPatent, ctx)) break;
        }

        expect(company.techState.unlockedPatents).toEqual([firstId]);
        expect(company.techState.patentProgress.size).toBe(0);
    });

    it('caps weekly progress so one week cannot fill the whole bar', () => {
        const company = companyWithTechState({ industry: 'ai_ml' });
        const costPerPatent = 10_000_000;
        const ctx = { ...patentRdContextFullPace(), patentWeeklyRandom01: 1 };
        applyRDToPatents(company, costPerPatent * 1_000_000, costPerPatent, ctx);
        const next = getNextPatentForCompany(company);
        const progress = company.techState.patentProgress.get(next!.id) ?? 0;
        expect(progress).toBe(PATENT_MAX_WEEKLY_PROGRESS_PERCENT);
    });

    it('scales weekly progress by stochastic efficiency when patentWeeklyRandom01 is set', () => {
        const costPerPatent = 10_000_000;
        const rdSpend = 5_000_000;
        const ctxBase = patentRdContextFullPace();
        const cLow = companyWithTechState({ industry: 'ai_ml' });
        const cHigh = companyWithTechState({ industry: 'ai_ml' });
        applyRDToPatents(cLow, rdSpend, costPerPatent, { ...ctxBase, patentWeeklyRandom01: 0 });
        applyRDToPatents(cHigh, rdSpend, costPerPatent, { ...ctxBase, patentWeeklyRandom01: 0.999999 });
        const nextId = getPatentsForIndustry('ai_ml')[0]!.id;
        const low = cLow.techState.patentProgress.get(nextId)!;
        const high = cHigh.techState.patentProgress.get(nextId)!;
        expect(high).toBeGreaterThan(low);
        expect(low / high).toBeCloseTo(PATENT_WEEKLY_RNG_EFFICIENCY_MIN / PATENT_WEEKLY_RNG_EFFICIENCY_MAX, 5);
    });
});

describe('getPatentProgressGameAgeMultiplier', () => {
    it('is at start multiplier on scenario start', () => {
        const d = new Date(2026, 0, 15);
        expect(getPatentProgressGameAgeMultiplier(d, d)).toBe(PATENT_EARLY_ERA_START_MULTIPLIER);
    });

    it('ramps to 1 after ramp years', () => {
        const start = new Date(2026, 0, 1);
        const end = new Date(start.getTime() + PATENT_EARLY_ERA_RAMP_YEARS * 365.25 * 24 * 60 * 60 * 1000);
        expect(getPatentProgressGameAgeMultiplier(end, start)).toBeCloseTo(1, 5);
    });
});
