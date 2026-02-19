import { describe, it, expect } from 'vitest';
import type { Company, GameState, Alliance } from '$lib/game/types';
import { createEmptyPortfolio } from '$lib/game/market/investments';
import {
    getPublicCompanyInfo,
    getPublicCompaniesInfo,
    canSeePrivateInfo,
    MAJOR_MILESTONE_KEYWORDS
} from '$lib/game/company/playerVisibility';

function makeCompany(overrides: Partial<Company> = {}): Company {
    const base: Company = {
        id: 'c1',
        name: 'Acme',
        founderId: 'p1',
        industry: 'ai_ml',
        location: 'san_francisco',
        status: 'active',
        cash: 1e6,
        creditLine: 0,
        creditUsed: 0,
        totalDebt: 0,
        dailyRevenue: 0,
        dailyCosts: {
            payroll: 0,
            aiServices: 0,
            infrastructure: 0,
            debtService: 0,
            rdSpend: 0,
            marketingSpend: 0,
            lobbyingSpend: 0,
            total: 0
        },
        weeklyRevenue: 0,
        trailingAnnualRevenue: 1e6,
        revenueGrowthRate: 0,
        valuation: 5e6,
        valuationAtStartOfYear: 5e6,
        sharesOutstanding: 1_000_000,
        sharePrice: 5,
        profitMargin: 0,
        netWorth: 6e6,
        marketShare: 0.01,
        productQuality: 50,
        brandStrength: 50,
        humanEmployees: 10,
        aiEmployees: { assistants: 2, workers: 1, managers: 0, executives: 0 },
        humanWorkforce: { count: 10, averageSalary: 100_000 },
        weeklyBudget: {
            rdPercent: 20,
            marketingPercent: 15,
            lobbyingPercent: 5,
            engineeringPercent: 0,
            manufacturingPercent: 0,
            reservePercent: 0,
            aiPayrollPercent: 0,
            hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
            investmentOrders: [],
            loanRequest: 0,
            loanRepayment: 0
        },
        weeklyBudgetRemaining: 100_000,
        portfolio: createEmptyPortfolio(),
        techState: {
            cumulativeRDSpend: 0,
            rdEfficiency: 1,
            milestoneProgress: new Map(),
            unlockedMilestones: ['basic_llms', 'agi_achieved', 'fusion_pilot'],
            firstMoverBonuses: new Map(),
            rdFocus: null,
            unlockedPatents: [],
            patentProgress: new Map()
        },
        humanityMetrics: {
            techAcceleration: 0,
            jobsCreatedNet: 0,
            ubiContributions: 0,
            openResearch: 0,
            crisisMitigation: 0,
            survivalBonus: 0,
            massLayoffs: 0,
            workerExploitation: 0,
            excessiveLobbying: 0,
            crisisProfiteering: 0
        },
        timeVote: 1
    };
    return { ...base, ...overrides };
}

function makeGameState(alliances: Alliance[] = []): GameState {
    return {
        macro: {} as GameState['macro'],
        config: {} as GameState['config'],
        companies: new Map(),
        events: [],
        eventLog: [],
        proposals: new Map(),
        alliances,
        techMilestones: [],
        currentDate: new Date(),
        tickCount: 0,
        timeControl: {} as GameState['timeControl'],
        macroHistory: []
    };
}

describe('MAJOR_MILESTONE_KEYWORDS', () => {
    it('includes expected keywords', () => {
        expect(MAJOR_MILESTONE_KEYWORDS).toContain('AGI');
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

    it('filters majorMilestones by MAJOR_MILESTONE_KEYWORDS (case-sensitive substring)', () => {
        const company = makeCompany({
            techState: {
                ...makeCompany().techState,
                unlockedMilestones: ['basic_llms', 'milestone_AGI_done', 'fusion_pilot', 'other_milestone']
            }
        });
        const publicInfo = getPublicCompanyInfo(company);
        expect(publicInfo.majorMilestones).toContain('milestone_AGI_done');
        expect(publicInfo.majorMilestones).toContain('fusion_pilot');
        expect(publicInfo.majorMilestones).not.toContain('basic_llms');
        expect(publicInfo.majorMilestones).not.toContain('other_milestone');
    });
});

describe('getPublicCompaniesInfo', () => {
    it('returns a map of company id to public info', () => {
        const companies = new Map<string, Company>([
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

    it('returns true when revealedInfo is non-empty', () => {
        const state = makeGameState();
        expect(canSeePrivateInfo('c1', 'c2', state, ['revenue'])).toBe(true);
    });

    it('returns false when no reveal and no alliance', () => {
        const state = makeGameState();
        expect(canSeePrivateInfo('c1', 'c2', state)).toBe(false);
        expect(canSeePrivateInfo('c1', 'c2', state, [])).toBe(false);
    });

    it('returns true when both companies are in an alliance with sharedResearch', () => {
        const state = makeGameState([
            {
                id: 'all1',
                members: ['c1', 'c2'],
                createdAt: new Date(),
                expiresAt: null,
                sharedResearch: true,
                nonAggression: false,
                tradeBenefits: false
            }
        ]);
        expect(canSeePrivateInfo('c1', 'c2', state)).toBe(true);
    });

    it('returns false when alliance exists but sharedResearch is false', () => {
        const state = makeGameState([
            {
                id: 'all1',
                members: ['c1', 'c2'],
                createdAt: new Date(),
                expiresAt: null,
                sharedResearch: false,
                nonAggression: false,
                tradeBenefits: false
            }
        ]);
        expect(canSeePrivateInfo('c1', 'c2', state)).toBe(false);
    });
});
