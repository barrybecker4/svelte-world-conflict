import { describe, it, expect } from 'vitest';
import type { Company, GameState } from '#lib/game/types.js';
import { processDividendPayout, computeWeeklyNetIncome } from '../weekly/weeklyDividends';

function makeMacro(): GameState['macro'] {
    return {
        politicalStability: 0.5,
        currentDate: new Date('2030-06-01'),
        regulatoryEnvironment: {}
    } as unknown as GameState['macro'];
}

function makeCompany(overrides: Partial<Company> = {}): Company {
    return {
        id: overrides.id ?? 'payer',
        name: overrides.name ?? 'Payer Co',
        founderId: overrides.founderId ?? 'founder-A',
        industry: 'ai_ml',
        location: 'san_francisco',
        status: 'active',
        cash: 1_000_000,
        creditLine: 0,
        creditUsed: 0,
        totalDebt: 0,
        dailyRevenue: 100_000,
        dailyCosts: {
            payroll: 0,
            aiServices: 0,
            infrastructure: 0,
            debtService: 0,
            rdSpend: 0,
            marketingSpend: 0,
            total: 50_000
        },
        weeklyRevenue: 700_000,
        trailingAnnualRevenue: 0,
        revenueGrowthRate: 0,
        valuation: 5_000_000,
        valuationAtStartOfYear: 5_000_000,
        sharesOutstanding: 1_000_000,
        sharePrice: 5,
        profitMargin: 0.5,
        netWorth: 6_000_000,
        marketShare: 0.01,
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
            investmentOrders: []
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
        humanityMetrics: { jobsCreatedNet: 0, massLayoffs: 0 },
        timeVote: 1,
        ...overrides
    } as unknown as Company;
}

function makeState(companies: Company[]): GameState {
    const map = new Map<string, Company>();
    for (const c of companies) map.set(c.id, c);
    return {
        companies: map,
        macro: makeMacro(),
        eventLog: [],
        currentDate: new Date('2030-06-01')
    } as unknown as GameState;
}

function totalSystemCash(state: GameState): number {
    let sum = 0;
    for (const c of state.companies.values()) sum += c.cash ?? 0;
    return sum;
}

describe('computeWeeklyNetIncome', () => {
    it('returns weeklyRevenue minus 7 * dailyCosts.total', () => {
        const c = makeCompany({ weeklyRevenue: 700_000, dailyCosts: { total: 50_000 } as Company['dailyCosts'] });
        expect(computeWeeklyNetIncome(c)).toBe(700_000 - 7 * 50_000);
    });

    it('handles missing fields defensively (0 each)', () => {
        const c = makeCompany({
            weeklyRevenue: undefined as unknown as number,
            dailyCosts: undefined as unknown as Company['dailyCosts']
        });
        expect(computeWeeklyNetIncome(c)).toBe(0);
    });
});

describe('processDividendPayout — no-op cases', () => {
    it('no payout when dividendRate === 0 (default)', () => {
        const c = makeCompany();
        const state = makeState([c]);
        const cashBefore = c.cash;
        const result = processDividendPayout(c, state);
        expect(result).toBeNull();
        expect(c.cash).toBe(cashBefore);
        expect(state.eventLog).toHaveLength(0);
    });

    it('no payout when weeklyNetIncome <= 0', () => {
        const c = makeCompany({
            dividendRate: 5,
            weeklyRevenue: 100_000,
            dailyCosts: { total: 50_000 } as Company['dailyCosts']
        });
        const state = makeState([c]);
        const result = processDividendPayout(c, state);
        expect(result).toBeNull();
        expect(state.eventLog).toHaveLength(0);
    });

    it('no payout when company is bankrupt', () => {
        const c = makeCompany({ dividendRate: 5, status: 'bankrupt' });
        const state = makeState([c]);
        expect(processDividendPayout(c, state)).toBeNull();
    });

    it('no payout when payout would round to 0 (tiny rate * tiny income)', () => {
        const c = makeCompany({
            dividendRate: 0.01,
            weeklyRevenue: 7_000,
            dailyCosts: { total: 990 } as Company['dailyCosts']
        });
        const state = makeState([c]);
        expect(processDividendPayout(c, state)).toBeNull();
    });
});

describe('processDividendPayout — single founder (no externals)', () => {
    it('founder portion is re-credited so payer net cash is unchanged', () => {
        const c = makeCompany({
            dividendRate: 5,
            weeklyRevenue: 700_000,
            dailyCosts: { total: 50_000 } as Company['dailyCosts']
        });
        const state = makeState([c]);
        const cashBefore = c.cash;
        const result = processDividendPayout(c, state);
        expect(result).not.toBeNull();
        expect(result!.payout).toBeGreaterThan(0);
        expect(c.cash).toBe(cashBefore);
        expect(state.eventLog).toHaveLength(1);
        const ev = state.eventLog[0];
        expect(ev.type).toBe('dividend_paid');
        expect((ev.data as { payout: number }).payout).toBe(result!.payout);
    });
});

describe('processDividendPayout — externals (stake_purchase shareholders)', () => {
    function setup() {
        const payer = makeCompany({
            id: 'payer',
            founderId: 'founder-A',
            sharesOutstanding: 1_000_000,
            cash: 5_000_000,
            dividendRate: 5,
            weeklyRevenue: 700_000,
            dailyCosts: { total: 50_000 } as Company['dailyCosts']
        });
        const human = makeCompany({
            id: 'human-buyer',
            founderId: 'founder-B',
            isAI: false,
            cash: 1_000_000,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map([['founder-A', 200_000]])
            }
        });
        const ai = makeCompany({
            id: 'ai-buyer',
            founderId: 'founder-C',
            isAI: true,
            cash: 1_000_000,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map([['founder-A', 100_000]])
            }
        });
        return { payer, human, ai };
    }

    it('global cash is conserved across the payout', () => {
        const { payer, human, ai } = setup();
        const state = makeState([payer, human, ai]);
        const before = totalSystemCash(state);
        processDividendPayout(payer, state);
        const after = totalSystemCash(state);
        expect(after).toBe(before);
    });

    it('payer cash decrement equals the external recipients sum exactly', () => {
        const { payer, human, ai } = setup();
        const state = makeState([payer, human, ai]);
        const payerCashBefore = payer.cash;
        const humanCashBefore = human.cash;
        const aiCashBefore = ai.cash;
        const result = processDividendPayout(payer, state);
        expect(result).not.toBeNull();
        const payerDelta = payerCashBefore - payer.cash;
        const externalDelta = human.cash - humanCashBefore + (ai.cash - aiCashBefore);
        expect(payerDelta).toBe(externalDelta);
    });

    it('proportions follow share counts (700k/200k/100k → 70%/20%/10%)', () => {
        const { payer, human, ai } = setup();
        const state = makeState([payer, human, ai]);
        const result = processDividendPayout(payer, state)!;
        const total = result.payout;
        const humanRecipient = result.recipients.find(r => r.recipientId === 'human-buyer')!;
        const aiRecipient = result.recipients.find(r => r.recipientId === 'ai-buyer')!;
        const founderRecipient = result.recipients.find(r => r.kind === 'founder')!;
        expect(humanRecipient.amount + aiRecipient.amount + founderRecipient.amount).toBe(total);
        expect(humanRecipient.amount / total).toBeCloseTo(0.2, 1);
        expect(aiRecipient.amount / total).toBeCloseTo(0.1, 1);
        expect(founderRecipient.amount / total).toBeCloseTo(0.7, 1);
    });

    it('dividend_paid log totalPayout matches sum of recipients[].amount', () => {
        const { payer, human, ai } = setup();
        const state = makeState([payer, human, ai]);
        processDividendPayout(payer, state);
        const ev = state.eventLog[0];
        const data = ev.data as { payout: number; recipients: Array<{ amount: number }> };
        const sum = data.recipients.reduce((acc, r) => acc + r.amount, 0);
        expect(sum).toBe(data.payout);
    });

    it('political stability bumps from human dividend dollars only (founder + human-buyer), not AI', () => {
        const { payer, human, ai } = setup();
        const state = makeState([payer, human, ai]);
        const stabilityBefore = state.macro!.politicalStability ?? 0;
        processDividendPayout(payer, state);
        const stabilityAfter = state.macro!.politicalStability ?? 0;
        expect(stabilityAfter).toBeGreaterThan(stabilityBefore);
    });

    it('AI-only payer + AI-only externals do NOT bump political stability', () => {
        const { payer, human, ai } = setup();
        payer.isAI = true;
        human.isAI = true;
        const state = makeState([payer, human, ai]);
        const stabilityBefore = state.macro!.politicalStability ?? 0;
        processDividendPayout(payer, state);
        const stabilityAfter = state.macro!.politicalStability ?? 0;
        expect(stabilityAfter).toBe(stabilityBefore);
    });
});

describe('processDividendPayout — multi-week reconciliation', () => {
    it('sum of dividend_paid log entries equals payer cash decrement over N weeks', () => {
        const payer = makeCompany({
            id: 'payer',
            founderId: 'founder-A',
            sharesOutstanding: 1_000_000,
            cash: 50_000_000,
            dividendRate: 7,
            weeklyRevenue: 7_000_000,
            dailyCosts: { total: 500_000 } as Company['dailyCosts']
        });
        const buyer = makeCompany({
            id: 'buyer',
            founderId: 'founder-B',
            isAI: true,
            cash: 0,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map([['founder-A', 250_000]])
            }
        });
        const state = makeState([payer, buyer]);

        const cashBefore = payer.cash;
        for (let i = 0; i < 12; i++) {
            payer.weeklyRevenue = 7_000_000;
            processDividendPayout(payer, state);
        }
        const cashAfter = payer.cash;
        const totalDecrement = cashBefore - cashAfter;

        const totalLogged = state.eventLog
            .filter(e => e.type === 'dividend_paid')
            .reduce((sum, e) => {
                const data = e.data as { recipients: Array<{ amount: number; kind: string }> };
                const externalSum = data.recipients
                    .filter(r => r.kind === 'external')
                    .reduce((s, r) => s + r.amount, 0);
                return sum + externalSum;
            }, 0);

        expect(totalDecrement).toBe(totalLogged);
        expect(state.eventLog).toHaveLength(12);
    });

    it('global system cash conserved across many weeks with multiple external buyers', () => {
        const payer = makeCompany({
            id: 'payer',
            founderId: 'founder-A',
            sharesOutstanding: 1_000_000,
            cash: 100_000_000,
            dividendRate: 4,
            weeklyRevenue: 1_400_000,
            dailyCosts: { total: 100_000 } as Company['dailyCosts']
        });
        const buyer1 = makeCompany({
            id: 'b1',
            founderId: 'founder-X',
            isAI: false,
            cash: 0,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map([['founder-A', 333_333]])
            }
        });
        const buyer2 = makeCompany({
            id: 'b2',
            founderId: 'founder-Y',
            isAI: true,
            cash: 0,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map([['founder-A', 166_667]])
            }
        });
        const state = makeState([payer, buyer1, buyer2]);

        const totalBefore = totalSystemCash(state);
        for (let i = 0; i < 52; i++) {
            payer.weeklyRevenue = 1_400_000;
            processDividendPayout(payer, state);
        }
        expect(totalSystemCash(state)).toBe(totalBefore);
    });
});

describe('processDividendPayout — concurrency / ordering', () => {
    it('a dividend_rate change immediately before payout uses the new rate', () => {
        const c = makeCompany({
            dividendRate: 0,
            weeklyRevenue: 700_000,
            dailyCosts: { total: 50_000 } as Company['dailyCosts']
        });
        const state = makeState([c]);
        c.dividendRate = 5;
        const result = processDividendPayout(c, state)!;
        expect(result.rate).toBe(5);
    });

    it('two consecutive ticks with no rate change emit identical-shape log entries', () => {
        const payer = makeCompany({
            id: 'payer',
            founderId: 'founder-A',
            cash: 10_000_000,
            dividendRate: 3,
            weeklyRevenue: 700_000,
            dailyCosts: { total: 50_000 } as Company['dailyCosts']
        });
        const state = makeState([payer]);
        processDividendPayout(payer, state);
        payer.weeklyRevenue = 700_000;
        processDividendPayout(payer, state);
        expect(state.eventLog).toHaveLength(2);
        const a = state.eventLog[0];
        const b = state.eventLog[1];
        expect(a.type).toBe(b.type);
        const dataA = a.data as { payout: number };
        const dataB = b.data as { payout: number };
        expect(dataA.payout).toBe(dataB.payout);
        expect(a.id).not.toBe(b.id);
    });

    it('per-tick share-registry snapshot: stake purchase that closes after one tick affects only the next tick', () => {
        const payer = makeCompany({
            id: 'payer',
            founderId: 'founder-A',
            sharesOutstanding: 1_000_000,
            cash: 10_000_000,
            dividendRate: 5,
            weeklyRevenue: 700_000,
            dailyCosts: { total: 50_000 } as Company['dailyCosts']
        });
        const buyer = makeCompany({
            id: 'buyer',
            founderId: 'founder-B',
            isAI: true,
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
        const state = makeState([payer, buyer]);

        const r1 = processDividendPayout(payer, state)!;
        expect(r1.recipients.find(rr => rr.recipientId === 'buyer')).toBeUndefined();

        buyer.portfolio!.player_companies.set('founder-A', 250_000);
        payer.weeklyRevenue = 700_000;
        const r2 = processDividendPayout(payer, state)!;
        expect(r2.recipients.find(rr => rr.recipientId === 'buyer')).toBeDefined();
    });
});
