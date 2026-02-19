import { describe, it, expect } from 'vitest';
import { CompanyDeserializer } from '../CompanyDeserializer';
import type { Company } from '../../types';

function minimalCompany(overrides: Partial<Company> = {}): Company {
    return {
        id: 'c1',
        founderId: 'p1',
        name: 'Test Co',
        industry: 'ai_ml',
        status: 'active',
        sharePrice: 100,
        sharesOutstanding: 1_000_000,
        techState: {
            cumulativeRDSpend: 0,
            rdEfficiency: 1,
            milestoneProgress: new Map(),
            unlockedMilestones: [],
            firstMoverBonuses: new Map(),
            rdFocus: null,
            unlockedPatents: [],
            patentProgress: new Map()
        },
        portfolio: {
            stock_index: 0,
            bond_index: 0,
            gold: 0,
            bitcoin: 0,
            real_estate: 0,
            player_companies: new Map()
        },
        ...overrides
    } as unknown as Company;
}

describe('CompanyDeserializer.deserializeCompanyMaps', () => {
    it('converts Record milestoneProgress to Map', () => {
        const company = minimalCompany({
            techState: {
                ...minimalCompany().techState!,
                milestoneProgress: { m1: 50, m2: 100 } as unknown as Map<string, number>
            }
        });
        CompanyDeserializer.deserializeCompanyMaps(company);
        expect(company.techState!.milestoneProgress instanceof Map).toBe(true);
        expect(company.techState!.milestoneProgress.get('m1')).toBe(50);
        expect(company.techState!.milestoneProgress.get('m2')).toBe(100);
    });

    it('converts Record firstMoverBonuses to Map', () => {
        const company = minimalCompany({
            techState: {
                ...minimalCompany().techState!,
                firstMoverBonuses: { bonus1: 0.2 } as unknown as Map<string, number>
            }
        });
        CompanyDeserializer.deserializeCompanyMaps(company);
        expect(company.techState!.firstMoverBonuses instanceof Map).toBe(true);
        expect(company.techState!.firstMoverBonuses.get('bonus1')).toBe(0.2);
    });

    it('converts portfolio.player_companies Record to Map', () => {
        const company = minimalCompany({
            portfolio: {
                ...minimalCompany().portfolio!,
                player_companies: { otherId: 100 } as unknown as Map<string, number>
            }
        });
        CompanyDeserializer.deserializeCompanyMaps(company);
        expect(company.portfolio!.player_companies instanceof Map).toBe(true);
        expect(company.portfolio!.player_companies.get('otherId')).toBe(100);
    });

    it('leaves existing Maps unchanged', () => {
        const milestoneProgress = new Map([['m1', 25]]);
        const company = minimalCompany({
            techState: {
                ...minimalCompany().techState!,
                milestoneProgress
            }
        });
        CompanyDeserializer.deserializeCompanyMaps(company);
        expect(company.techState!.milestoneProgress).toBe(milestoneProgress);
        expect(company.techState!.milestoneProgress.get('m1')).toBe(25);
    });

    it('initializes missing techState and sets default Maps', () => {
        const company = minimalCompany({ techState: undefined });
        (company as { techState?: unknown }).techState = undefined;
        CompanyDeserializer.deserializeCompanyMaps(company);
        expect(company.techState).toBeDefined();
        expect(company.techState!.milestoneProgress instanceof Map).toBe(true);
        expect(company.techState!.patentProgress instanceof Map).toBe(true);
        expect(Array.isArray(company.techState!.unlockedPatents)).toBe(true);
    });
});
