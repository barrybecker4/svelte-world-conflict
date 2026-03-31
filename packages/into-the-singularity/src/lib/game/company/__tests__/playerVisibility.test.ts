import { describe, it, expect } from 'vitest';
import { makeAlliance, makeCompany, makeGameState, makeTechState } from '$lib/game/company/testUtils/factories';
import {
    getPublicCompanyInfo,
    getPublicCompaniesInfo,
    canSeePrivateInfo,
    MAJOR_MILESTONE_KEYWORDS
} from '$lib/game/company/playerVisibility';

describe('MAJOR_MILESTONE_KEYWORDS', () => {
    it('includes expected keywords', () => {
        expect(MAJOR_MILESTONE_KEYWORDS).toContain('agi');
        expect(MAJOR_MILESTONE_KEYWORDS).toContain('singularity');
    });
});

describe('getPublicCompanyInfo', () => {
    it('mirrors company id, name, industry, location, status', () => {
        const company = makeCompany({ id: 'x', name: 'Y', industry: 'biotech', location: 'london' });
        const publicInfo = getPublicCompanyInfo(company);
        expect(publicInfo.id).toBe('x');
        expect(publicInfo.name).toBe('Y');
        expect(publicInfo.industry).toBe('biotech');
        expect(publicInfo.location).toBe('london');
        expect(publicInfo.status).toBe('active');
    });

    it('sets totalEmployees to human + AI count', () => {
        const company = makeCompany({
            humanEmployees: 5,
            aiEmployees: { assistants: 1, workers: 2, managers: 1, executives: 0 }
        });
        const publicInfo = getPublicCompanyInfo(company);
        expect(publicInfo.totalEmployees).toBe(5 + 1 + 2 + 1);
        expect(publicInfo.humanEmployees).toBe(5);
    });

    it('includes aiDifficulty and aiStance when company is AI', () => {
        const company = makeCompany({
            id: 'ai-c',
            isAI: true,
            aiDifficulty: 'hard',
            aiStance: 'maximalist'
        });
        const publicInfo = getPublicCompanyInfo(company);
        expect(publicInfo.aiDifficulty).toBe('hard');
        expect(publicInfo.aiStance).toBe('maximalist');
    });

    it('omits ai fields for human companies', () => {
        const company = makeCompany({ id: 'h-c', isAI: false });
        const publicInfo = getPublicCompanyInfo(company);
        expect(publicInfo.aiDifficulty).toBeUndefined();
        expect(publicInfo.aiStance).toBeUndefined();
    });

    it('filters majorMilestones by MAJOR_MILESTONE_KEYWORDS (case-sensitive substring)', () => {
        const company = makeCompany({
            techState: makeTechState({
                unlockedMilestones: ['basic_llms', 'agi', 'proto_agi', 'fusion_pilot', 'other_milestone']
            })
        });
        const publicInfo = getPublicCompanyInfo(company);
        expect(publicInfo.majorMilestones).toContain('agi');
        expect(publicInfo.majorMilestones).toContain('proto_agi');
        expect(publicInfo.majorMilestones).toContain('fusion_pilot');
        expect(publicInfo.majorMilestones).not.toContain('basic_llms');
        expect(publicInfo.majorMilestones).not.toContain('other_milestone');
    });
});

describe('getPublicCompaniesInfo', () => {
    it('returns a map of company id to public info', () => {
        const companies = new Map([
            ['a', makeCompany({ id: 'a', name: 'A' })],
            ['b', makeCompany({ id: 'b', name: 'B' })]
        ]);
        const publicMap = getPublicCompaniesInfo(companies);
        expect(publicMap.size).toBe(2);
        expect(publicMap.get('a')?.name).toBe('A');
        expect(publicMap.get('b')?.name).toBe('B');
    });
});

describe('canSeePrivateInfo', () => {
    it('returns true when viewer and target are the same company', () => {
        const state = makeGameState();
        expect(canSeePrivateInfo('c1', 'c1', state)).toBe(true);
    });

    it('returns true when reveal targets the same company', () => {
        const state = makeGameState();
        expect(
            canSeePrivateInfo('c1', 'c2', state, { targetCompanyId: 'c2', revealedFields: ['revenue'] })
        ).toBe(true);
    });

    it('returns false when reveal targets a different company', () => {
        const state = makeGameState();
        expect(
            canSeePrivateInfo('c1', 'c2', state, { targetCompanyId: 'c3', revealedFields: ['revenue'] })
        ).toBe(false);
    });

    it('returns false when reveal lists empty fields', () => {
        const state = makeGameState();
        expect(canSeePrivateInfo('c1', 'c2', state, { targetCompanyId: 'c2', revealedFields: [] })).toBe(
            false
        );
    });

    it('returns true for full counterparty reveal when revealedFields is omitted', () => {
        const state = makeGameState();
        expect(canSeePrivateInfo('c1', 'c2', state, { targetCompanyId: 'c2' })).toBe(true);
    });

    it('returns false when no reveal and no alliance', () => {
        const state = makeGameState();
        expect(canSeePrivateInfo('c1', 'c2', state)).toBe(false);
        expect(canSeePrivateInfo('c1', 'c2', state, undefined)).toBe(false);
    });

    it('returns true when both companies are in an alliance with sharedResearch', () => {
        const state = makeGameState([makeAlliance({ sharedResearch: true })]);
        expect(canSeePrivateInfo('c1', 'c2', state)).toBe(true);
    });

    it('returns false when alliance exists but sharedResearch is false', () => {
        const state = makeGameState([makeAlliance({ sharedResearch: false })]);
        expect(canSeePrivateInfo('c1', 'c2', state)).toBe(false);
    });
});
