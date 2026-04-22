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

    it('normalizes partial techState fields needed by company calculations', () => {
        const company = minimalCompany({
            techState: {
                milestoneProgress: {} as unknown as Map<string, number>,
                firstMoverBonuses: undefined,
                patentProgress: undefined,
                licensedMilestones: { licensor: ['agi'] } as unknown as Map<string, string[]>,
                unlockedMilestones: undefined,
                unlockedPatents: undefined,
                rdEfficiency: undefined,
                rdFocus: 123 as unknown as string,
                cumulativeRDSpend: undefined
            } as unknown as Company['techState']
        });

        CompanyDeserializer.deserializeCompanyMaps(company);

        expect(company.techState!.licensedMilestones instanceof Map).toBe(true);
        expect(company.techState!.licensedMilestones?.get('licensor')).toEqual(['agi']);
        expect(company.techState!.unlockedMilestones).toEqual([]);
        expect(Array.isArray(company.techState!.unlockedPatents)).toBe(true);
        expect(company.techState!.rdEfficiency).toBe(1);
        expect(company.techState!.rdFocus).toBeNull();
        expect(company.techState!.cumulativeRDSpend).toBe(0);
    });

    it('maps legacy aiStance bitcoiner to maximalist for AI companies', () => {
        const company = minimalCompany({
            isAI: true,
            aiStance: 'bitcoiner' as unknown as Company['aiStance']
        });
        CompanyDeserializer.deserializeCompanyMaps(company);
        expect(company.aiStance).toBe('maximalist');
    });

    it('normalizes aiCompanyPreset and drops invalid preset values', () => {
        const validPresetCompany = minimalCompany({
            isAI: true,
            aiCompanyPreset: 'nvidia'
        });
        CompanyDeserializer.deserializeCompanyMaps(validPresetCompany);
        expect(validPresetCompany.aiCompanyPreset).toBe('nvidia');

        const invalidPresetCompany = minimalCompany({
            isAI: true,
            aiCompanyPreset: 'invalid_preset' as unknown as Company['aiCompanyPreset']
        });
        CompanyDeserializer.deserializeCompanyMaps(invalidPresetCompany);
        expect(invalidPresetCompany.aiCompanyPreset).toBeUndefined();
    });
});

describe('CompanyDeserializer.deserializeCompanies', () => {
    it('deserializes Maps for every company in the map', () => {
        const company1 = minimalCompany({
            id: 'c1',
            techState: {
                ...minimalCompany().techState!,
                milestoneProgress: { a: 1, b: 2 } as unknown as Map<string, number>
            }
        });
        const company2 = minimalCompany({
            id: 'c2',
            techState: {
                ...minimalCompany().techState!,
                firstMoverBonuses: { x: 0.5 } as unknown as Map<string, number>
            }
        });
        const companies = new Map<string, Company>([
            ['c1', company1],
            ['c2', company2]
        ]);
        CompanyDeserializer.deserializeCompanies(companies);
        expect(company1.techState!.milestoneProgress instanceof Map).toBe(true);
        expect(company1.techState!.milestoneProgress.get('a')).toBe(1);
        expect(company2.techState!.firstMoverBonuses instanceof Map).toBe(true);
        expect(company2.techState!.firstMoverBonuses.get('x')).toBe(0.5);
    });
});
