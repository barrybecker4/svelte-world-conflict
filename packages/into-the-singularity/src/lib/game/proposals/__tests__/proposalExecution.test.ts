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
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            },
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
            portfolio: {
                stock_index: 10,
                bond_index: 10,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            },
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

        const impact = executeProposal(proposal, state as any);

        expect(acquirer.cash).toBe(1_000_000 - 400_000 + 100_000);
        expect(acquirer.humanEmployees).toBe(70);
        expect(acquirer.techState.milestoneProgress.get('m1')).toBe(0.5);
        expect(acquirer.techState.unlockedMilestones).toContain('m1');
        expect(target.status).toBe('acquired');
        expect(target.acquiredByCompanyId).toBe(acquirer.id);

        expect(impact).toBeDefined();
        expect(impact!.targetCompanyId).toBe('target');
        expect(impact!.milestonesGained).toBe(1);
        expect(impact!.patentsGained).toBe(0);
        const cashRow = impact!.rows.find(r => r.key === 'cash');
        expect(cashRow).toEqual({
            key: 'cash',
            label: 'Cash',
            previous: 1_000_000,
            delta: -300_000,
            next: 700_000
        });
        expect(impact!.rows.find(r => r.key === 'humanEmployees')).toMatchObject({
            previous: 50,
            delta: 20,
            next: 70
        });
        expect(impact!.rows.find(r => r.key === 'stock_index')).toMatchObject({
            previous: 0,
            delta: 10,
            next: 10
        });
    });

    it('executeAcquisition impact report includes stake delta for stock consideration', () => {
        const companies = new Map();
        const acquirer = minimalCompany({
            id: 'acquirer',
            founderId: 'founder-a',
            cash: 2_000_000,
            sharePrice: 25,
            humanEmployees: 10,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            },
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
            founderId: 'founder-b',
            cash: 50_000,
            status: 'active',
            humanEmployees: 5,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            },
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
        companies.set(acquirer.id, acquirer);
        companies.set(target.id, target);
        const state = {
            companies,
            currentDate: new Date(),
            alliances: [],
            macro: { globalPopulation: 8e9 }
        };
        const price = 100_000;
        const newShares = price / acquirer.sharePrice;
        const proposal = {
            id: 'p2',
            fromCompanyId: acquirer.id,
            toCompanyId: target.id,
            type: 'acquisition' as const,
            terms: { acquisitionPrice: price, stockVsCash: 1 },
            status: 'accepted' as const,
            createdAt: new Date(),
            expiresAt: new Date()
        };

        const impact = executeProposal(proposal, state as any);

        const stake = impact!.stakeRows.find(s => s.founderId === 'founder-b');
        expect(stake).toBeDefined();
        expect(stake!.delta).toBeCloseTo(newShares);
        expect(stake!.previous).toBe(0);
        expect(stake!.next).toBeCloseTo(newShares);
    });

    it('executeStakePurchase transfers cash and shares', () => {
        const companies = new Map();
        const buyer = minimalCompany({
            id: 'buyer',
            cash: 50_000,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            }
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
        expect(buyer.portfolio.player_companies.get(target.founderId)).toBe(200);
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

    it('executeTrade transfers cash between companies', () => {
        const companies = new Map();
        const fromCompany = minimalCompany({ id: 'from', cash: 10_000 });
        const toCompany = minimalCompany({ id: 'to', cash: 0 });
        companies.set(fromCompany.id, fromCompany);
        companies.set(toCompany.id, toCompany);
        const state = {
            companies,
            currentDate: new Date(),
            alliances: [],
            macro: { globalPopulation: 8e9 }
        };
        const proposal = {
            id: 'p-trade',
            fromCompanyId: fromCompany.id,
            toCompanyId: toCompany.id,
            type: 'trade' as const,
            terms: {
                offering: [{ type: 'cash' as const, amount: 3_000 }],
                requesting: [{ type: 'cash' as const, amount: 1_000 }]
            },
            status: 'accepted' as const,
            createdAt: new Date(),
            expiresAt: new Date()
        };
        executeProposal(proposal, state as any);
        expect(fromCompany.cash).toBe(10_000 - 3_000 + 1_000);
        expect(toCompany.cash).toBe(0 + 3_000 - 1_000);
    });

    it('executeTrade throws when insufficient cash for transfer', () => {
        const companies = new Map();
        const fromCompany = minimalCompany({ id: 'from', cash: 100 });
        const toCompany = minimalCompany({ id: 'to', cash: 0 });
        companies.set(fromCompany.id, fromCompany);
        companies.set(toCompany.id, toCompany);
        const state = { companies, currentDate: new Date(), alliances: [], macro: { globalPopulation: 8e9 } };
        const proposal = {
            id: 'p-trade',
            fromCompanyId: fromCompany.id,
            toCompanyId: toCompany.id,
            type: 'trade' as const,
            terms: { offering: [{ type: 'cash' as const, amount: 500 }], requesting: [] },
            status: 'accepted' as const,
            createdAt: new Date(),
            expiresAt: new Date()
        };
        expect(() => executeProposal(proposal, state as any)).toThrow(/Insufficient cash/);
    });

    it('executeTrade uses cash as bitcoin when monetary standard is bitcoin', () => {
        const companies = new Map();
        const fromCompany = minimalCompany({ id: 'from', cash: 100 });
        const toCompany = minimalCompany({
            id: 'to',
            cash: 0,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        companies.set(fromCompany.id, fromCompany);
        companies.set(toCompany.id, toCompany);
        const state = {
            companies,
            currentDate: new Date(),
            alliances: [],
            macro: { globalPopulation: 8e9, monetaryStandard: 'bitcoin' }
        };
        const proposal = {
            id: 'p-btc-std',
            fromCompanyId: fromCompany.id,
            toCompanyId: toCompany.id,
            type: 'trade' as const,
            terms: { offering: [{ type: 'bitcoin' as const, amount: 40 }], requesting: [] },
            status: 'accepted' as const,
            createdAt: new Date(),
            expiresAt: new Date()
        };
        executeProposal(proposal, state as any);
        expect(fromCompany.cash).toBe(60);
        expect(toCompany.cash).toBe(40);
    });

    it('executeTrade transfers bitcoin from portfolio when not monetary standard', () => {
        const companies = new Map();
        const fromCompany = minimalCompany({
            id: 'from',
            cash: 0,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 100,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        const toCompany = minimalCompany({
            id: 'to',
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        companies.set(fromCompany.id, fromCompany);
        companies.set(toCompany.id, toCompany);
        const state = {
            companies,
            currentDate: new Date(),
            alliances: [],
            macro: { globalPopulation: 8e9, monetaryStandard: 'fiat' }
        };
        const proposal = {
            id: 'p-trade',
            fromCompanyId: fromCompany.id,
            toCompanyId: toCompany.id,
            type: 'trade' as const,
            terms: { offering: [{ type: 'bitcoin' as const, amount: 40 }], requesting: [] },
            status: 'accepted' as const,
            createdAt: new Date(),
            expiresAt: new Date()
        };
        executeProposal(proposal, state as any);
        expect(fromCompany.portfolio.bitcoin).toBe(60);
        expect(toCompany.portfolio.bitcoin).toBe(40);
    });

    it('executePatentLicense grants milestones and transfers license fee', () => {
        const companies = new Map();
        const licensor = minimalCompany({
            id: 'licensor',
            cash: 0,
            techState: {
                ...minimalCompany({ id: 't' }).techState,
                unlockedMilestones: ['agi'],
                licensedMilestones: new Map()
            } as any
        });
        const licensee = minimalCompany({
            id: 'licensee',
            cash: 1_000,
            techState: {
                ...minimalCompany({ id: 't2' }).techState,
                unlockedMilestones: [],
                licensedMilestones: new Map()
            } as any
        });
        companies.set(licensor.id, licensor);
        companies.set(licensee.id, licensee);
        const state = { companies, currentDate: new Date(), alliances: [], macro: { globalPopulation: 8e9 } };
        const proposal = {
            id: 'p-lic',
            fromCompanyId: licensor.id,
            toCompanyId: licensee.id,
            type: 'patent_license' as const,
            terms: { licensesFromInitiator: ['agi'], licenseFee: 200 },
            status: 'accepted' as const,
            createdAt: new Date(),
            expiresAt: new Date()
        };
        executeProposal(proposal, state as any);
        expect(licensee.techState.licensedMilestones?.get(licensor.id)).toEqual(['agi']);
        expect(licensee.cash).toBe(800);
        expect(licensor.cash).toBe(200);
    });

    it('executeBusinessUnitSale reduces seller revenue and workforce and caps human count', () => {
        const companies = new Map();
        const buyer = minimalCompany({ id: 'buyer', cash: 1_000_000 });
        const seller = minimalCompany({
            id: 'seller',
            cash: 0,
            status: 'active',
            trailingAnnualRevenue: 1_000_000,
            dailyRevenue: 1000,
            weeklyRevenue: 7000,
            humanEmployees: 100,
            aiEmployees: { assistants: 10, workers: 20, managers: 2, executives: 0 },
            humanWorkforce: { count: 100, averageSalary: 50_000 }
        });
        companies.set(buyer.id, buyer);
        companies.set(seller.id, seller);
        const state = {
            companies,
            currentDate: new Date(),
            alliances: [],
            macro: { globalPopulation: 8e9 }
        };
        const proposal = {
            id: 'p-bu',
            fromCompanyId: buyer.id,
            toCompanyId: seller.id,
            type: 'business_unit_sale' as const,
            terms: {
                businessUnitPrice: 50_000,
                revenueSharePercent: 50,
                workforceSharePercent: 50
            },
            status: 'accepted' as const,
            createdAt: new Date(),
            expiresAt: new Date()
        };
        executeProposal(proposal, state as any);
        expect(buyer.cash).toBe(1_000_000 - 50_000);
        expect(seller.cash).toBe(50_000);
        expect(seller.trailingAnnualRevenue).toBe(500_000);
        expect(seller.humanEmployees).toBe(50);
        expect(seller.aiEmployees.assistants).toBe(5);
        expect(seller.humanWorkforce.count).toBe(50);
    });
});
