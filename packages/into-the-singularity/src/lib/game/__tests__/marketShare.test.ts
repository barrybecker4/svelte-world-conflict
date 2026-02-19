import { describe, it, expect } from 'vitest';
import type { Company, Industry, MacroState } from '$lib/game/types';
import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
import { createEmptyPortfolio } from '$lib/game/market/investments';
import { MARKET_SHARE_FLOOR_PERCENT, MARKET_SHARE_BASE_CAP_PERCENT } from '$lib/game/constants/gameConstants';

function makeCompany(overrides: Partial<Company> & { industry: Industry }): Company {
    const dailyCosts = {
        payroll: 0,
        aiServices: 0,
        infrastructure: 0,
        debtService: 0,
        rdSpend: 0,
        marketingSpend: 0,
        lobbyingSpend: 0,
        total: 0
    };
    const base: Company = {
        id: 'c1',
        name: 'Test Co',
        founderId: 'p1',
        industry: 'ai_ml',
        location: 'san_francisco',
        status: 'active',
        cash: 1e6,
        creditLine: 0,
        creditUsed: 0,
        totalDebt: 0,
        dailyRevenue: 0,
        dailyCosts,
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
        aiEmployees: { assistants: 0, workers: 0, managers: 0, executives: 0 },
        humanWorkforce: {
            count: 10,
            averageSalary: 100_000
        },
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
            excessiveLobbying: 0,
            crisisProfiteering: 0
        },
        timeVote: 1
    };
    return { ...base, ...overrides };
}

function makeMacro(regulatoryOverrides?: Partial<Record<Industry, number>>): MacroState {
    const regulatoryEnvironment: Record<Industry, number> = {
        ai_ml: 0.5,
        robotics: 0.5,
        biotech: 0.5,
        energy: 0.5,
        finance: 0.5,
        semiconductors: 0.5,
        consumer_tech: 0.5,
        defense: 0.5
    };
    if (regulatoryOverrides) {
        for (const [k, v] of Object.entries(regulatoryOverrides)) {
            regulatoryEnvironment[k as Industry] = v;
        }
    }
    return {
        gdpGrowthRate: 0.025,
        globalGdp: 100e12,
        inflationRate: 0.03,
        interestRate: 0.05,
        unemploymentRate: 0.05,
        debtToGdp: 1,
        laborForce: 160e6,
        assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50000, realEstateIndex: 300000 },
        marketSentiment: 0.5,
        fearIndex: 20,
        monetaryStandard: 'fiat',
        fiatConfidence: 95,
        bitcoinAdoption: 1,
        btcCirculatingSupply: 19.5e6,
        btcDeflationRate: 0,
        cumulativeInflation: 0,
        yearsOnBtcStandard: 0,
        achievedMilestones: [],
        globalAIPopulation: { total: 0, byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 } },
        aiProductivityGain: 0,
        energyCostMultiplier: 1,
        techProgressMultiplier: {} as MacroState['techProgressMultiplier'],
        globalPopulation: 8e9,
        populationGrowthRateMultiplier: 1,
        lifeExpectancy: 75,
        ubiAmount: 0,
        politicalStability: 0.8,
        regulatoryEnvironment,
        activeEvents: [],
        pendingCascades: [],
        policyDecisions: new Map(),
        pendingPolicyQuestions: [],
        yearsElapsed: 0,
        singularityReached: false,
        lastGdpUpdate: new Date(),
        lastInflationUpdate: new Date(),
        lastUnemploymentUpdate: new Date(),
        lastInterestRateUpdate: new Date(),
        lastBitcoinAdoptionUpdate: new Date(),
        lastBtcSupplyDecay: new Date(),
        interestRateHistory: [0.05],
        effectiveInterestRate: 0.05,
        marketStress: 0,
        expectedInflation: 0.03,
        expectedInterestRate: 0.05,
        unemploymentHistory: [0.05],
        previousUnemploymentRate: 0.05,
        aggregateWealth: 0,
        previousAggregateWealth: 0,
        wealthChangeRate: 0,
        assetCorrelations: {
            stockBond: 0,
            stockGold: 0,
            stockBitcoin: 0,
            stockRealEstate: 0,
            bondGold: 0,
            bondBitcoin: 0,
            bondRealEstate: 0,
            goldBitcoin: 0.1,
            goldRealEstate: 0.1,
            bitcoinRealEstate: 0.1
        }
    } as MacroState;
}

describe('CorporateCalculator.computeCompetitivenessScore', () => {
    it('returns equal score for equal inputs', () => {
        const a = makeCompany({
            industry: 'ai_ml',
            productQuality: 50,
            brandStrength: 50,
            revenueGrowthRate: 0,
            profitMargin: 0
        });
        const b = makeCompany({
            industry: 'ai_ml',
            productQuality: 50,
            brandStrength: 50,
            revenueGrowthRate: 0,
            profitMargin: 0
        });
        expect(CorporateCalculator.computeCompetitivenessScore(a)).toBe(
            CorporateCalculator.computeCompetitivenessScore(b)
        );
        expect(CorporateCalculator.computeCompetitivenessScore(a, makeMacro())).toBe(
            CorporateCalculator.computeCompetitivenessScore(b, makeMacro())
        );
    });

    it('returns higher score for higher product quality', () => {
        const low = makeCompany({ industry: 'ai_ml', productQuality: 10, brandStrength: 50 });
        const high = makeCompany({ industry: 'ai_ml', productQuality: 90, brandStrength: 50 });
        expect(CorporateCalculator.computeCompetitivenessScore(high)).toBeGreaterThan(
            CorporateCalculator.computeCompetitivenessScore(low)
        );
    });

    it('returns higher score for higher brand strength', () => {
        const low = makeCompany({ industry: 'ai_ml', productQuality: 50, brandStrength: 10 });
        const high = makeCompany({ industry: 'ai_ml', productQuality: 50, brandStrength: 90 });
        expect(CorporateCalculator.computeCompetitivenessScore(high)).toBeGreaterThan(
            CorporateCalculator.computeCompetitivenessScore(low)
        );
    });

    it('returns higher score for higher revenue growth', () => {
        const low = makeCompany({ industry: 'ai_ml', revenueGrowthRate: -0.2 });
        const high = makeCompany({ industry: 'ai_ml', revenueGrowthRate: 0.5 });
        expect(CorporateCalculator.computeCompetitivenessScore(high)).toBeGreaterThan(
            CorporateCalculator.computeCompetitivenessScore(low)
        );
    });

    it('returns strictly positive score', () => {
        const c = makeCompany({ industry: 'ai_ml', productQuality: 0, brandStrength: 0, revenueGrowthRate: -0.5 });
        expect(CorporateCalculator.computeCompetitivenessScore(c)).toBeGreaterThanOrEqual(0.01);
    });
});

describe('CorporateCalculator.redistributeMarketShareByIndustry', () => {
    it('single company competes with rest of market and gets at most cap', () => {
        const c = makeCompany({ industry: 'ai_ml', marketShare: 0.01 });
        const map = new Map<string, Company>([['c1', c]]);
        CorporateCalculator.redistributeMarketShareByIndustry(map);
        expect(c.marketShare).toBeGreaterThan(0);
        expect(c.marketShare).toBeLessThanOrEqual(MARKET_SHARE_BASE_CAP_PERCENT + 1);
    });

    it('splits player portion between two equal companies roughly 50-50', () => {
        const a = makeCompany({ id: 'a', industry: 'ai_ml', marketShare: 0.01, productQuality: 50, brandStrength: 50 });
        const b = makeCompany({ id: 'b', industry: 'ai_ml', marketShare: 0.01, productQuality: 50, brandStrength: 50 });
        const map = new Map<string, Company>([
            ['a', a],
            ['b', b]
        ]);
        CorporateCalculator.redistributeMarketShareByIndustry(map);
        const total = a.marketShare + b.marketShare;
        expect(total).toBeLessThan(100);
        expect(total).toBeGreaterThan(0);
        const ratioA = a.marketShare / total;
        expect(ratioA).toBeGreaterThanOrEqual(0.4);
        expect(ratioA).toBeLessThanOrEqual(0.6);
    });

    it('gives higher share to higher score company, respecting cap', () => {
        const strong = makeCompany({
            id: 'strong',
            industry: 'finance',
            marketShare: 10,
            productQuality: 90,
            brandStrength: 90,
            revenueGrowthRate: 0.2
        });
        const weak = makeCompany({
            id: 'weak',
            industry: 'finance',
            marketShare: 10,
            productQuality: 30,
            brandStrength: 30,
            revenueGrowthRate: -0.1
        });
        const map = new Map<string, Company>([
            ['strong', strong],
            ['weak', weak]
        ]);
        CorporateCalculator.redistributeMarketShareByIndustry(map);
        const total = strong.marketShare + weak.marketShare;
        expect(total).toBeLessThan(100);
        expect(strong.marketShare).toBeGreaterThanOrEqual(weak.marketShare);
        expect(strong.marketShare).toBeLessThanOrEqual(MARKET_SHARE_BASE_CAP_PERCENT + 1);
    });

    it('enforces floor so no active company goes below 0.01%', () => {
        const dominant = makeCompany({
            id: 'dom',
            industry: 'defense',
            marketShare: 80,
            productQuality: 99,
            brandStrength: 99,
            revenueGrowthRate: 0.5
        });
        const weak = makeCompany({
            id: 'w',
            industry: 'defense',
            marketShare: 20,
            productQuality: 1,
            brandStrength: 1,
            revenueGrowthRate: -0.5
        });
        const map = new Map<string, Company>([
            ['dom', dominant],
            ['w', weak]
        ]);
        CorporateCalculator.redistributeMarketShareByIndustry(map);
        expect(weak.marketShare).toBeGreaterThanOrEqual(MARKET_SHARE_FLOOR_PERCENT);
        const total = dominant.marketShare + weak.marketShare;
        expect(total).toBeLessThan(100);
        expect(total).toBeGreaterThan(0);
    });

    it('skips bankrupt companies', () => {
        const active = makeCompany({ id: 'a', industry: 'biotech', marketShare: 0.01 });
        const bankrupt = makeCompany({ id: 'b', industry: 'biotech', marketShare: 50, status: 'bankrupt' });
        const map = new Map<string, Company>([
            ['a', active],
            ['b', bankrupt]
        ]);
        CorporateCalculator.redistributeMarketShareByIndustry(map);
        expect(active.marketShare).toBeLessThan(100);
        expect(active.marketShare).toBeGreaterThan(0);
        expect(bankrupt.marketShare).toBe(50);
    });

    it('uses lower target cap in highly regulated industry', () => {
        const macro = makeMacro({ ai_ml: 1.0 });
        const a = makeCompany({ id: 'a', industry: 'ai_ml', marketShare: 5, productQuality: 80, brandStrength: 80 });
        const b = makeCompany({ id: 'b', industry: 'ai_ml', marketShare: 5, productQuality: 20, brandStrength: 20 });
        const map = new Map<string, Company>([
            ['a', a],
            ['b', b]
        ]);
        CorporateCalculator.redistributeMarketShareByIndustry(map, macro);
        expect(a.marketShare + b.marketShare).toBeLessThan(100);
        expect(a.marketShare).toBeGreaterThanOrEqual(b.marketShare);
    });

    it('single new entrant stays small when rest of market dominates', () => {
        const c = makeCompany({ industry: 'ai_ml', marketShare: 0.01, productQuality: 50, brandStrength: 50 });
        const map = new Map<string, Company>([['c1', c]]);
        CorporateCalculator.redistributeMarketShareByIndustry(map);
        expect(c.marketShare).toBeLessThanOrEqual(5);
        expect(c.marketShare).toBeGreaterThanOrEqual(MARKET_SHARE_FLOOR_PERCENT);
    });
});
