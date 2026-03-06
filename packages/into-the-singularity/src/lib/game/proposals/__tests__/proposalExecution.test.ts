import { describe, it, expect } from 'vitest';
import { executeProposal } from '../proposalExecution';
import { minimalCompany } from '../../ai/__tests__/aiTestHelpers';

describe('executeProposal', () => {
    it('throws when from or to company missing', () => {
        const companies = new Map();
        const acquirer = minimalCompany({ id: 'acquirer', cash: 1e9 });
        companies.set(acquirer.id, acquirer);
        const proposal = {
            id: 'p1',
            fromCompanyId: 'acquirer',
            toCompanyId: 'missing',
            type: 'acquisition' as const,
            terms: { acquisitionPrice: 500_000, stockVsCash: 0 },
            status: 'accepted' as const,
            createdAt: new Date(),
            expiresAt: new Date()
        };
        const state = {
            companies,
            currentDate: new Date(),
            alliances: []
        };
        expect(() => executeProposal(proposal, state as any)).toThrow(/companies not found/);
    });

    it('executeAcquisition merges target into acquirer and marks target acquired', () => {
        const companies = new Map();
        const acquirer = minimalCompany({
            id: 'acquirer',
            cash: 1_000_000,
            sharePrice: 10,
            humanEmployees: 50,
            aiEmployees: { assistants: 0, workers: 0, managers: 0, executives: 0 },
            portfolio: { stock_index: 0, bond_index: 0, gold: 0, bitcoin: 0, real_estate: 0, player_companies: new Map() },
            techState: {
                milestoneProgress: new Map(),
                unlockedMilestones: [],
                unlockedPatents: [],
                firstMoverBonuses: new Map(),
                patentProgress: new Map(),
                cumulativeRDSpend: 0,
                rdEfficiency: 1,
                rdFocus: null
            }
        });
        const target = minimalCompany({
            id: 'target',
            cash: 100_000,
            status: 'active',
            humanEmployees: 20,
            aiEmployees: { assistants: 1, workers: 0, managers: 0, executives: 0 },
            portfolio: { stock_index: 10, bond_index: 10, gold: 0, bitcoin: 0, real_estate: 0, player_companies: new Map() },
            techState: {
                milestoneProgress: new Map([['m1', 0.5]]),
                unlockedMilestones: ['m1'],
                unlockedPatents: [],
                firstMoverBonuses: new Map(),
                patentProgress: new Map(),
                cumulativeRDSpend: 0,
                rdEfficiency: 1,
                rdFocus: null
            }
        });
        companies.set(acquirer.id, acquirer);
        companies.set(target.id, target);
        const state = {
            companies,
            currentDate: new Date(),
            alliances: [],
            macro: { globalPopulation: 8e9 }
        };
        const proposal = {
            id: 'p1',
            fromCompanyId: acquirer.id,
            toCompanyId: target.id,
            type: 'acquisition' as const,
            terms: { acquisitionPrice: 400_000, stockVsCash: 0 },
            status: 'accepted' as const,
            createdAt: new Date(),
            expiresAt: new Date()
        };

        executeProposal(proposal, state as any);

        expect(acquirer.cash).toBe(1_000_000 - 400_000 + 100_000);
        expect(acquirer.humanEmployees).toBe(70);
        expect(acquirer.techState.milestoneProgress.get('m1')).toBe(0.5);
        expect(acquirer.techState.unlockedMilestones).toContain('m1');
        expect(target.status).toBe('acquired');
    });

    it('executeStakePurchase transfers cash and shares', () => {
        const companies = new Map();
        const buyer = minimalCompany({
            id: 'buyer',
            cash: 50_000,
            portfolio: { stock_index: 0, bond_index: 0, gold: 0, bitcoin: 0, real_estate: 0, player_companies: new Map() }
        });
        const target = minimalCompany({
            id: 'target',
            sharePrice: 100,
            status: 'active'
        });
        companies.set(buyer.id, buyer);
        companies.set(target.id, target);
        const state = { companies, currentDate: new Date(), alliances: [] };
        const proposal = {
            id: 'p1',
            fromCompanyId: buyer.id,
            toCompanyId: target.id,
            type: 'stake_purchase' as const,
            terms: { sharesRequested: 200, pricePerShare: 100 },
            status: 'accepted' as const,
            createdAt: new Date(),
            expiresAt: new Date()
        };

        executeProposal(proposal, state as any);

        expect(buyer.cash).toBe(50_000 - 20_000);
        expect(buyer.portfolio.player_companies.get(target.id)).toBe(200);
    });

    it('executeCrossLicense licenses milestones both ways and transfers both fee contributions', () => {
        const companies = new Map();
        const fromCompany = minimalCompany({
            id: 'from',
            cash: 500,
            techState: {
                ...minimalCompany({ id: 'from-template' }).techState,
                unlockedMilestones: ['agi'],
                licensedMilestones: new Map()
            } as any
        });
        const toCompany = minimalCompany({
            id: 'to',
            cash: 300,
            techState: {
                ...minimalCompany({ id: 'to-template' }).techState,
                unlockedMilestones: ['agi'],
                licensedMilestones: new Map()
            } as any
        });

        companies.set(fromCompany.id, fromCompany);
        companies.set(toCompany.id, toCompany);

        const state = {
            companies,
            currentDate: new Date(),
            alliances: [],
            macro: { globalPopulation: 8e9 }
        };
        const proposal = {
            id: 'p2',
            fromCompanyId: fromCompany.id,
            toCompanyId: toCompany.id,
            type: 'cross_license' as const,
            terms: {
                licensesFromInitiator: ['agi'],
                licensesFromRecipient: ['agi'],
                crossLicenseFeeFromInitiator: 100,
                crossLicenseFeeFromRecipient: 40
            },
            status: 'accepted' as const,
            createdAt: new Date(),
            expiresAt: new Date()
        };

        executeProposal(proposal, state as any);

        expect(fromCompany.cash).toBe(500 - 100 + 40);
        expect(toCompany.cash).toBe(300 + 100 - 40);
        expect(toCompany.techState.licensedMilestones?.get(fromCompany.id)).toEqual(['agi']);
        expect(fromCompany.techState.licensedMilestones?.get(toCompany.id)).toEqual(['agi']);
    });
});
