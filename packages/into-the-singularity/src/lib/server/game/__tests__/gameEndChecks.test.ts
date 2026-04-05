import { describe, it, expect } from 'vitest';
import type { Company, GameRecord, GameState } from '$lib/game/types';
import {
    getCurrentGameYear,
    areAllCompaniesBankrupt,
    getWinnerByNetWorth,
    getSingleNonBankruptCompanyId,
    applyGameEndChecks
} from '../lifecycle/gameEndChecks';

function company(overrides: Partial<Company> & { id: string; status: Company['status'] }): Company {
    const { id, name, status, netWorth, ...rest } = overrides;
    return {
        ...rest,
        id,
        name: name ?? 'Co',
        founderId: 'p1',
        industry: 'ai_ml',
        location: 'san_francisco',
        status,
        cash: 0,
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
            total: 0
        },
        weeklyRevenue: 0,
        trailingAnnualRevenue: 0,
        revenueGrowthRate: 0,
        valuation: 0,
        valuationAtStartOfYear: 0,
        sharesOutstanding: 0,
        sharePrice: 0,
        profitMargin: 0,
        netWorth: netWorth ?? 0,
        marketShare: 0,
        productQuality: 50,
        brandStrength: 50,
        humanEmployees: 0,
        aiEmployees: { assistants: 0, workers: 0, managers: 0, executives: 0 },
        humanWorkforce: { count: 0, averageSalary: 0 },
        weeklyBudget: {
            rdPercent: 0,
            marketingPercent: 0,
            engineeringPercent: 0,
            manufacturingPercent: 0,
            aiPayrollPercent: 0,
            hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
            investmentOrders: [],
            loanRequest: 0,
            loanRepayment: 0
        },
        weeklyBudgetRemaining: 0,
        portfolio: { stock_index: 0, bond_index: 0, gold: 0, bitcoin: 0, real_estate: 0, player_companies: new Map() },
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
        humanityMetrics: {
            techAcceleration: 0,
            jobsCreatedNet: 0,
            ubiContributions: 0,
            openResearch: 0,
            crisisMitigation: 0,
            survivalBonus: 0,
            massLayoffs: 0,
            workerExploitation: 0,
            crisisProfiteering: 0
        },
        timeVote: 1
    } as Company;
}

function gameRecord(overrides: Partial<GameRecord> = {}): GameRecord {
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        players: [],
        gameState: null,
        createdAt: 0,
        lastUpdateAt: 0,
        ...overrides
    };
}

function gameState(overrides: Partial<GameState> = {}): GameState {
    return {
        config: {
            maxPlayers: 4,
            aiPlayerCount: 0,
            aiDifficulty: 'medium',
            startDate: new Date('2030-01-01'),
            endCondition: { type: 'lastPlayerStanding' },
            baseTimeRate: 1,
            startingTier: 'small',
            startingCapitalRange: [0, 0],
            startingEmployeeRange: [0, 0],
            initialAssetPrices: {
                stockIndex: 100,
                bondIndex: 100,
                goldPerOz: 2000,
                bitcoinPrice: 50000,
                realEstateIndex: 100
            },
            blackSwanMultiplier: 1,
            inflationVolatilityMultiplier: 1,
            btcPassiveAdoptionDailyK: 0.00042,
            wealthWeight: 0.7,
            humanityWeight: 0.3
        },
        macro: { singularityReached: false } as GameState['macro'],
        companies: new Map(),
        events: [],
        eventLog: [],
        proposals: new Map(),
        alliances: [],
        techMilestones: [],
        currentDate: new Date('2035-06-15'),
        tickCount: 0,
        timeControl: {} as GameState['timeControl'],
        macroHistory: [],
        ...overrides
    } as GameState;
}

describe('getCurrentGameYear', () => {
    it('returns year from Date', () => {
        expect(getCurrentGameYear({ currentDate: new Date('2032-07-01') })).toBe(2032);
        expect(getCurrentGameYear({ currentDate: new Date(2000, 0, 1) })).toBe(2000);
    });

    it('returns year from ISO string after deserialization', () => {
        expect(getCurrentGameYear({ currentDate: '2040-12-31T23:59:59.999Z' })).toBe(2040);
        expect(getCurrentGameYear({ currentDate: '1999-06-15' })).toBe(1999);
    });
});

describe('areAllCompaniesBankrupt', () => {
    it('returns false for empty Map', () => {
        expect(areAllCompaniesBankrupt(new Map())).toBe(false);
    });

    it('returns false for empty Record', () => {
        expect(areAllCompaniesBankrupt({})).toBe(false);
    });

    it('returns true when every company is bankrupt (Map)', () => {
        const companies = new Map<string, Company>([
            ['a', company({ id: 'a', status: 'bankrupt' })],
            ['b', company({ id: 'b', status: 'bankrupt' })]
        ]);
        expect(areAllCompaniesBankrupt(companies)).toBe(true);
    });

    it('returns true when every company is bankrupt (Record)', () => {
        const companies: Record<string, Company> = {
            a: company({ id: 'a', status: 'bankrupt' }),
            b: company({ id: 'b', status: 'bankrupt' })
        };
        expect(areAllCompaniesBankrupt(companies)).toBe(true);
    });

    it('returns false when at least one company is active', () => {
        const companies = new Map<string, Company>([
            ['a', company({ id: 'a', status: 'bankrupt' })],
            ['b', company({ id: 'b', status: 'active' })]
        ]);
        expect(areAllCompaniesBankrupt(companies)).toBe(false);
    });

    it('returns false when at least one company is acquired', () => {
        const companies = new Map<string, Company>([
            ['a', company({ id: 'a', status: 'bankrupt' })],
            ['b', company({ id: 'b', status: 'acquired' })]
        ]);
        expect(areAllCompaniesBankrupt(companies)).toBe(false);
    });
});

describe('getWinnerByNetWorth', () => {
    it('returns tie when all companies are bankrupt', () => {
        const companies = new Map<string, Company>([['a', company({ id: 'a', status: 'bankrupt', netWorth: 0 })]]);
        expect(getWinnerByNetWorth(companies)).toEqual({ tie: true });
    });

    it('returns tie when companies list is empty', () => {
        expect(getWinnerByNetWorth(new Map())).toEqual({ tie: true });
    });

    it('returns single winner when one company has highest netWorth', () => {
        const companies = new Map<string, Company>([
            ['a', company({ id: 'a', status: 'active', netWorth: 100 })],
            ['b', company({ id: 'b', status: 'active', netWorth: 200 })],
            ['c', company({ id: 'c', status: 'active', netWorth: 50 })]
        ]);
        expect(getWinnerByNetWorth(companies)).toEqual({ winnerCompanyId: 'b' });
    });

    it('breaks tie deterministically by company id (lexicographic)', () => {
        const companies = new Map<string, Company>([
            ['z', company({ id: 'z', status: 'active', netWorth: 100 })],
            ['a', company({ id: 'a', status: 'active', netWorth: 100 })],
            ['m', company({ id: 'm', status: 'active', netWorth: 100 })]
        ]);
        expect(getWinnerByNetWorth(companies)).toEqual({ winnerCompanyId: 'a' });
    });

    it('ignores bankrupt companies when computing max netWorth', () => {
        const companies = new Map<string, Company>([
            ['a', company({ id: 'a', status: 'bankrupt', netWorth: 999 })],
            ['b', company({ id: 'b', status: 'active', netWorth: 50 })]
        ]);
        expect(getWinnerByNetWorth(companies)).toEqual({ winnerCompanyId: 'b' });
    });

    it('ignores acquired companies when computing max netWorth', () => {
        const companies = new Map<string, Company>([
            ['a', company({ id: 'a', status: 'acquired', netWorth: 999 })],
            ['b', company({ id: 'b', status: 'active', netWorth: 50 })]
        ]);
        expect(getWinnerByNetWorth(companies)).toEqual({ winnerCompanyId: 'b' });
    });

    it('handles undefined netWorth as 0', () => {
        const c = company({ id: 'only', status: 'active', netWorth: 10 });
        delete (c as { netWorth?: number }).netWorth;
        const companies = new Map<string, Company>([['only', c]]);
        expect(getWinnerByNetWorth(companies)).toEqual({ winnerCompanyId: 'only' });
    });

    it('works with Record<string, Company>', () => {
        const companies: Record<string, Company> = {
            x: company({ id: 'x', status: 'active', netWorth: 300 }),
            y: company({ id: 'y', status: 'active', netWorth: 100 })
        };
        expect(getWinnerByNetWorth(companies)).toEqual({ winnerCompanyId: 'x' });
    });
});

describe('getSingleNonBankruptCompanyId', () => {
    it('returns null for empty companies', () => {
        expect(getSingleNonBankruptCompanyId(new Map())).toBe(null);
    });

    it('returns company id when exactly one is non-bankrupt', () => {
        const companies = new Map<string, Company>([
            ['a', company({ id: 'a', status: 'bankrupt' })],
            ['b', company({ id: 'b', status: 'active' })],
            ['c', company({ id: 'c', status: 'bankrupt' })]
        ]);
        expect(getSingleNonBankruptCompanyId(companies)).toBe('b');
    });

    it('returns null when two or more are non-bankrupt', () => {
        const companies = new Map<string, Company>([
            ['a', company({ id: 'a', status: 'active' })],
            ['b', company({ id: 'b', status: 'active' })]
        ]);
        expect(getSingleNonBankruptCompanyId(companies)).toBe(null);
    });

    it('returns null when all are bankrupt', () => {
        const companies = new Map<string, Company>([['a', company({ id: 'a', status: 'bankrupt' })]]);
        expect(getSingleNonBankruptCompanyId(companies)).toBe(null);
    });

    it('ignores acquired shells — only active companies count as standing', () => {
        const companies = new Map<string, Company>([
            ['a', company({ id: 'a', status: 'bankrupt' })],
            ['b', company({ id: 'b', status: 'acquired' })]
        ]);
        expect(getSingleNonBankruptCompanyId(companies)).toBe(null);
    });

    it('returns sole active id when other companies are only acquired or bankrupt', () => {
        const companies = new Map<string, Company>([
            ['a', company({ id: 'a', status: 'active' })],
            ['b', company({ id: 'b', status: 'acquired' })]
        ]);
        expect(getSingleNonBankruptCompanyId(companies)).toBe('a');
    });

    it('works with Record<string, Company>', () => {
        const companies: Record<string, Company> = {
            sole: company({ id: 'sole', status: 'active' })
        };
        expect(getSingleNonBankruptCompanyId(companies)).toBe('sole');
    });
});

describe('applyGameEndChecks', () => {
    it('returns false and does not mutate when gameRecord.status is not ACTIVE', () => {
        const record = gameRecord({ status: 'COMPLETED', winnerCompanyId: 'x' });
        const state = gameState({
            companies: new Map([['x', company({ id: 'x', status: 'active' })]])
        });
        const changed = applyGameEndChecks(record, state);
        expect(changed).toBe(false);
        expect(record.status).toBe('COMPLETED');
        expect(record.winnerCompanyId).toBe('x');
    });

    it('completes game with singularity and sets winner by net worth', () => {
        const record = gameRecord();
        const state = gameState({
            macro: { singularityReached: true } as GameState['macro'],
            companies: new Map([
                ['a', company({ id: 'a', status: 'active', netWorth: 100 })],
                ['b', company({ id: 'b', status: 'active', netWorth: 500 })],
                ['c', company({ id: 'c', status: 'active', netWorth: 200 })]
            ])
        });
        const before = record.completedAt;
        const changed = applyGameEndChecks(record, state);
        expect(changed).toBe(true);
        expect(record.status).toBe('COMPLETED');
        expect(record.completedAt).toBeDefined();
        expect(record.completedAt).toBeGreaterThanOrEqual(before ?? 0);
        expect(record.endReason).toBe('singularity');
        expect(record.winnerCompanyId).toBe('b');
    });

    it('completes game with humanity_wipeout when extinctionReached, no winner', () => {
        const record = gameRecord();
        const state = gameState({
            macro: { extinctionReached: true, singularityReached: false } as GameState['macro'],
            companies: new Map([
                ['a', company({ id: 'a', status: 'active', netWorth: 100 })],
                ['b', company({ id: 'b', status: 'active', netWorth: 500 })]
            ])
        });
        const changed = applyGameEndChecks(record, state);
        expect(changed).toBe(true);
        expect(record.status).toBe('COMPLETED');
        expect(record.endReason).toBe('humanity_wipeout');
        expect(record.winnerCompanyId).toBeUndefined();
    });

    it('extinction takes precedence over singularity', () => {
        const record = gameRecord();
        const state = gameState({
            macro: { extinctionReached: true, singularityReached: true } as GameState['macro'],
            companies: new Map([
                ['a', company({ id: 'a', status: 'active', netWorth: 100 })],
                ['b', company({ id: 'b', status: 'active', netWorth: 500 })]
            ])
        });
        const changed = applyGameEndChecks(record, state);
        expect(changed).toBe(true);
        expect(record.status).toBe('COMPLETED');
        expect(record.endReason).toBe('humanity_wipeout');
        expect(record.winnerCompanyId).toBeUndefined();
    });

    it('completes game with humanity_wipeout when occurredEventIds contains extinction event (defensive)', () => {
        const record = gameRecord();
        const state = gameState({
            macro: {
                extinctionReached: false,
                occurredEventIds: ['nuclear_war_collapse', 'nuclear_war_extinction']
            } as GameState['macro'],
            companies: new Map([
                ['a', company({ id: 'a', status: 'active', netWorth: 100 })],
                ['b', company({ id: 'b', status: 'active', netWorth: 500 })]
            ])
        });
        const changed = applyGameEndChecks(record, state);
        expect(changed).toBe(true);
        expect(record.status).toBe('COMPLETED');
        expect(record.endReason).toBe('humanity_wipeout');
        expect(record.winnerCompanyId).toBeUndefined();
    });

    it('completes game with endReason tie when all companies are bankrupt', () => {
        const record = gameRecord();
        const state = gameState({
            companies: new Map([
                ['a', company({ id: 'a', status: 'bankrupt' })],
                ['b', company({ id: 'b', status: 'bankrupt' })]
            ])
        });
        const changed = applyGameEndChecks(record, state);
        expect(changed).toBe(true);
        expect(record.status).toBe('COMPLETED');
        expect(record.endReason).toBe('tie');
        expect(record.winnerCompanyId).toBeUndefined();
    });

    it('completes game with endReason all_humans_out when only human goes bankrupt (AIs still active)', () => {
        const record = gameRecord({
            players: [
                { playerId: 'human1', companyId: 'humanCo', name: 'Human', isAI: false, joinedAt: 0 },
                { playerId: 'ai1', companyId: 'aiCo', name: 'AI', isAI: true, joinedAt: 0 }
            ]
        });
        const state = gameState({
            companies: new Map([
                ['humanCo', company({ id: 'humanCo', founderId: 'human1', status: 'bankrupt' })],
                ['aiCo', company({ id: 'aiCo', founderId: 'ai1', status: 'active' })]
            ])
        });
        const changed = applyGameEndChecks(record, state);
        expect(changed).toBe(true);
        expect(record.status).toBe('COMPLETED');
        expect(record.endReason).toBe('all_humans_out');
        expect(record.winnerCompanyId).toBeUndefined();
    });

    it('completes game at endYear with winner by netWorth', () => {
        const record = gameRecord();
        const state = gameState({
            config: {
                ...gameState().config,
                endCondition: { type: 'endYear', year: 2040 }
            } as GameState['config'],
            currentDate: new Date('2040-06-01'),
            companies: new Map([
                ['a', company({ id: 'a', status: 'active', netWorth: 100 })],
                ['b', company({ id: 'b', status: 'active', netWorth: 500 })],
                ['c', company({ id: 'c', status: 'active', netWorth: 200 })]
            ])
        });
        const changed = applyGameEndChecks(record, state);
        expect(changed).toBe(true);
        expect(record.status).toBe('COMPLETED');
        expect(record.endReason).toBe('end_year');
        expect(record.winnerCompanyId).toBe('b');
    });

    it('completes game with tie when at endYear but all companies bankrupt (all-bankrupt checked first)', () => {
        const record = gameRecord();
        const state = gameState({
            config: {
                ...gameState().config,
                endCondition: { type: 'endYear', year: 2040 }
            } as GameState['config'],
            currentDate: new Date('2040-01-01'),
            companies: new Map([['a', company({ id: 'a', status: 'bankrupt' })]])
        });
        const changed = applyGameEndChecks(record, state);
        expect(changed).toBe(true);
        expect(record.status).toBe('COMPLETED');
        expect(record.endReason).toBe('tie');
        expect(record.winnerCompanyId).toBeUndefined();
    });

    it('does not complete before endYear when endCondition is endYear', () => {
        const record = gameRecord();
        const state = gameState({
            config: {
                ...gameState().config,
                endCondition: { type: 'endYear', year: 2050 }
            } as GameState['config'],
            currentDate: new Date('2040-01-01'),
            companies: new Map([
                ['a', company({ id: 'a', status: 'active' })],
                ['b', company({ id: 'b', status: 'active' })]
            ])
        });
        const changed = applyGameEndChecks(record, state);
        expect(changed).toBe(false);
        expect(record.status).toBe('ACTIVE');
    });

    it('completes game with last_standing when exactly one non-bankrupt (no endYear)', () => {
        const record = gameRecord();
        const state = gameState({
            config: { ...gameState().config, endCondition: { type: 'lastPlayerStanding' } } as GameState['config'],
            companies: new Map([
                ['a', company({ id: 'a', status: 'bankrupt' })],
                ['b', company({ id: 'b', status: 'active' })]
            ])
        });
        const changed = applyGameEndChecks(record, state);
        expect(changed).toBe(true);
        expect(record.status).toBe('COMPLETED');
        expect(record.endReason).toBe('last_standing');
        expect(record.winnerCompanyId).toBe('b');
    });

    it('completes game with last_standing when one active remains and rivals are acquired shells', () => {
        const record = gameRecord();
        const state = gameState({
            config: { ...gameState().config, endCondition: { type: 'lastPlayerStanding' } } as GameState['config'],
            companies: new Map([
                ['a', company({ id: 'a', status: 'active' })],
                ['b', company({ id: 'b', status: 'acquired' })]
            ])
        });
        const changed = applyGameEndChecks(record, state);
        expect(changed).toBe(true);
        expect(record.endReason).toBe('last_standing');
        expect(record.winnerCompanyId).toBe('a');
    });

    it('completes game with end_year when past endYear and one non-bankrupt (winner by netWorth)', () => {
        const record = gameRecord();
        const state = gameState({
            config: {
                ...gameState().config,
                endCondition: { type: 'endYear', year: 2040 }
            } as GameState['config'],
            currentDate: new Date('2045-01-01'),
            companies: new Map([
                ['a', company({ id: 'a', status: 'bankrupt' })],
                ['b', company({ id: 'b', status: 'active', netWorth: 100 })]
            ])
        });
        const changed = applyGameEndChecks(record, state);
        expect(changed).toBe(true);
        expect(record.endReason).toBe('end_year');
        expect(record.winnerCompanyId).toBe('b');
    });

    it('returns false when game is active, no singularity, not all bankrupt, no endYear yet, multiple non-bankrupt', () => {
        const record = gameRecord();
        const state = gameState({
            companies: new Map([
                ['a', company({ id: 'a', status: 'active' })],
                ['b', company({ id: 'b', status: 'active' })]
            ])
        });
        const changed = applyGameEndChecks(record, state);
        expect(changed).toBe(false);
        expect(record.status).toBe('ACTIVE');
    });

    it('respects currentDate as ISO string (deserialized state)', () => {
        const record = gameRecord();
        const state = gameState({
            config: {
                ...gameState().config,
                endCondition: { type: 'endYear', year: 2040 }
            } as GameState['config'],
            currentDate: '2040-07-01T12:00:00.000Z' as unknown as Date,
            companies: new Map([['a', company({ id: 'a', status: 'active', netWorth: 100 })]])
        });
        const changed = applyGameEndChecks(record, state);
        expect(changed).toBe(true);
        expect(record.endReason).toBe('end_year');
        expect(record.winnerCompanyId).toBe('a');
    });

    it('singularity takes precedence over all-bankrupt', () => {
        const record = gameRecord();
        const state = gameState({
            macro: { singularityReached: true } as GameState['macro'],
            companies: new Map([['a', company({ id: 'a', status: 'bankrupt' })]])
        });
        const changed = applyGameEndChecks(record, state);
        expect(changed).toBe(true);
        expect(record.status).toBe('COMPLETED');
        expect(record.endReason).toBe('singularity');
        expect(record.winnerCompanyId).toBeUndefined();
    });

    it('all-bankrupt is checked before endYear', () => {
        const record = gameRecord();
        const state = gameState({
            config: {
                ...gameState().config,
                endCondition: { type: 'endYear', year: 2040 }
            } as GameState['config'],
            currentDate: new Date('2040-06-01'),
            companies: new Map([
                ['a', company({ id: 'a', status: 'bankrupt' })],
                ['b', company({ id: 'b', status: 'bankrupt' })]
            ])
        });
        const changed = applyGameEndChecks(record, state);
        expect(changed).toBe(true);
        expect(record.endReason).toBe('tie');
        expect(record.winnerCompanyId).toBeUndefined();
    });
});
