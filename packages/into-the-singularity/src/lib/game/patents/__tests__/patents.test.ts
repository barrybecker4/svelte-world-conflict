import { describe, it, expect } from 'vitest';
import {
    applyRDToPatents,
    getPatentsForIndustry,
    getNextPatentForCompany
} from '../patents';
import { PATENT_PROGRESS_FACTOR } from '../../constants/gameConstants';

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
        const progressPerSpend =
            (1 / costPerPatent) * 1 * 100 * PATENT_PROGRESS_FACTOR;
        const rdSpendForFull = 100 / progressPerSpend;

        const result = applyRDToPatents(company, rdSpendForFull, costPerPatent);

        expect(result).toBeDefined();
        expect(result?.id).toBe(getPatentsForIndustry('ai_ml')[0]?.id);
        expect(company.techState.unlockedPatents).toContain(result!.id);
        expect(company.techState.patentProgress.has(result!.id)).toBe(false);
    });

    it('mutates state: adds to unlockedPatents and clears progress on unlock', () => {
        const company = companyWithTechState({ industry: 'ai_ml' });
        const firstId = getPatentsForIndustry('ai_ml')[0]?.id;
        const costPerPatent = 10_000_000;
        const progressPerSpend =
            (1 / costPerPatent) * 1 * 100 * PATENT_PROGRESS_FACTOR;
        const rdSpendForFull = 100 / progressPerSpend;

        applyRDToPatents(company, rdSpendForFull, costPerPatent);

        expect(company.techState.unlockedPatents).toEqual([firstId]);
        expect(company.techState.patentProgress.size).toBe(0);
    });
});
