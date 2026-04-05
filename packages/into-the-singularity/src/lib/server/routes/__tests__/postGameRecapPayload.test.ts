import { describe, expect, it } from 'vitest';
import type { Company, GameRecord, GameState, MacroHistorySnapshot, PlayerRecord } from '$lib/game/types';
import { buildPostGameRecapPayload } from '../postGameRecapPayload';

function snap(partial: Partial<MacroHistorySnapshot>): MacroHistorySnapshot {
    return {
        gdpGrowthRate: 0,
        globalGdp: 1,
        inflationRate: 0,
        unemploymentRate: 0,
        interestRate: 0,
        debtToGdp: 0,
        marketSentiment: 0,
        bitcoinAdoption: 0,
        fiatConfidence: 0,
        btcDeflationRate: 0,
        aiWorkforcePercentage: 0,
        assetPrices: {
            stockIndex: 1,
            bondIndex: 1,
            gold: 1,
            bitcoin: 1,
            realEstate: 1
        },
        companySharePrices: {},
        ...partial
    };
}

function minimalCompany(
    id: string,
    opts: { name: string; netWorth: number; isAI?: boolean; aiDifficulty?: Company['aiDifficulty'] }
): Company {
    const { name, netWorth, isAI = false, aiDifficulty } = opts;
    return {
        id,
        name,
        founderId: 'p1',
        industry: 'ai_ml',
        location: 'san_francisco',
        status: 'active',
        isAI,
        aiStance: 'diversified',
        aiDifficulty,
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
        netWorth,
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
        portfolio: {
            stock_index: 0,
            bond_index: 0,
            gold: 0,
            bitcoin: 0,
            real_estate: 0,
            player_companies: new Map()
        },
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

function completedGame(overrides: Partial<GameRecord> = {}): GameRecord {
    const players: PlayerRecord[] = [
        { playerId: 'p1', companyId: 'c_winner', name: 'Alice', isAI: false, joinedAt: 0 },
        { playerId: 'p2', companyId: 'c2', name: 'Bob', isAI: false, joinedAt: 0 }
    ];
    const companies = new Map<string, Company>([
        ['c_winner', minimalCompany('c_winner', { name: 'Winner Co', netWorth: 500 })],
        ['c2', minimalCompany('c2', { name: 'Runner Up', netWorth: 100 })]
    ]);
    const achievedMilestones = ['m_a', 'm_b', 'm_c', 'm_d', 'm_e', 'm_f', 'm_g', 'm_h', 'm_i'];
    const gameState: GameState = {
        config: {} as GameState['config'],
        macro: {
            achievedMilestones,
            singularityReached: true,
            extinctionReached: false
        } as GameState['macro'],
        companies,
        events: [],
        eventLog: [
            {
                id: 'e1',
                type: 'tech_unlock',
                timestamp: new Date('2030-01-01'),
                title: 'T1',
                description: '',
                data: { milestone: 'm_dup' }
            },
            {
                id: 'e2',
                type: 'tech_unlock',
                timestamp: new Date('2030-06-01'),
                title: 'T2',
                description: '',
                data: { milestone: 'm_dup' }
            },
            {
                id: 'e3',
                type: 'tech_unlock',
                timestamp: new Date('2031-01-01'),
                title: 'T3',
                description: '',
                data: { milestone: 'm_unique' }
            }
        ],
        proposals: new Map(),
        alliances: [],
        techMilestones: [],
        currentDate: new Date('2035-12-31'),
        tickCount: 0,
        timeControl: {} as GameState['timeControl'],
        macroHistory: [
            {
                date: new Date('2030-01-01'),
                indicators: snap({ bitcoinAdoption: 5, aiWorkforcePercentage: 0.05 })
            },
            {
                date: new Date('2035-12-31'),
                indicators: snap({ bitcoinAdoption: 50, aiWorkforcePercentage: 0.4 })
            }
        ]
    };
    return {
        gameId: 'recap-test-game',
        status: 'COMPLETED',
        players,
        gameState,
        createdAt: 0,
        lastUpdateAt: 0,
        completedAt: 1_700_000_000_000,
        winnerCompanyId: 'c_winner',
        endReason: 'singularity',
        ...overrides
    };
}

describe('buildPostGameRecapPayload', () => {
    it('throws when gameState is missing', () => {
        const game: GameRecord = {
            gameId: 'g',
            status: 'COMPLETED',
            players: [],
            gameState: null,
            createdAt: 0,
            lastUpdateAt: 0
        };
        expect(() => buildPostGameRecapPayload(game)).toThrow('requires gameState');
    });

    it('builds rankings, capped global milestones, deduped event-log milestones, macro highlights, and what-if line', () => {
        const game = completedGame();
        const payload = buildPostGameRecapPayload(game);

        expect(payload.gameId).toBe('recap-test-game');
        expect(payload.status).toBe('COMPLETED');
        expect(payload.completedAt).toBe(1_700_000_000_000);
        expect(payload.endReason).toBe('singularity');
        expect(payload.winnerCompanyId).toBe('c_winner');
        expect(payload.winnerName).toBe('Winner Co');

        expect(payload.rankings).toHaveLength(2);
        expect(payload.rankings[0].companyId).toBe('c_winner');
        expect(payload.rankings[0].rank).toBe(1);
        expect(payload.rankings[0].netWorth).toBe(500);
        expect(payload.rankings[0].playerName).toBe('Alice');
        expect(payload.rankings[1].companyId).toBe('c2');

        const globalIds = payload.keyMilestones.global.map(m => m.id);
        expect(globalIds).toEqual(['m_a', 'm_b', 'm_c', 'm_e', 'm_f', 'm_g', 'm_h', 'm_i']);

        expect(payload.keyMilestones.fromEventLog.map(m => m.id)).toEqual(['m_dup', 'm_unique']);

        expect(payload.macro.highlights.length).toBeGreaterThan(0);
        expect(payload.macro.highlights.some(l => l.includes('Macro snapshots span'))).toBe(true);

        expect(payload.whatIfLine.length).toBeGreaterThan(0);
        expect(payload.whatIfLine.toLowerCase()).not.toContain('too little');
    });
});
