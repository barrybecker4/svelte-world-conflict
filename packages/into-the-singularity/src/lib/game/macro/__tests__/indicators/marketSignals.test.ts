import { describe, expect, it, vi } from 'vitest';
import {
    updateBitcoinAdoption,
    updateFearIndexMeanReversion,
    updateFiatConfidence,
    updateInterestRates,
    updateMarketSentiment,
    updatePoliticalStabilityMeanReversion
} from '../../macroIndicators';
import type { Company } from '../../../types';
import { createEmptyPortfolio } from '../../../market/investments';
import { BTC_AVAILABLE_SUPPLY } from '../../../constants/gameConstants';
import { createGameState, createMacroState } from '../helpers/macroTestUtils';

function createBitcoinHolder(bitcoin: number): Company {
    return {
        id: 'btc-holder',
        name: 'BTC Holder',
        founderId: 'player-1',
        industry: 'ai_ml',
        location: 'san_francisco',
        status: 'active',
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
        sharesOutstanding: 1_000_000,
        sharePrice: 0,
        profitMargin: 0,
        netWorth: 0,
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
            hiringPlan: {
                humans: 0,
                aiAssistants: 0,
                aiWorkers: 0,
                aiManagers: 0,
                aiExecutives: 0
            },
            investmentOrders: [],
            loanRequest: 0,
            loanRepayment: 0
        },
        weeklyBudgetRemaining: 0,
        portfolio: { ...createEmptyPortfolio(), bitcoin },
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
    };
}

describe('updateBitcoinAdoption', () => {
    it('increases adoption more when companies hold more BTC and price is above baseline', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        const supply = BTC_AVAILABLE_SUPPLY;
        const maxGameHoldings = supply * 0.25;
        const baseline = 100_000;
        const steps = 200;

        const macroWithoutHoldings = createMacroState({
            bitcoinAdoption: 20,
            btcCirculatingSupply: supply,
            fiatConfidence: 60,
            activeEvents: [],
            cumulativeInflation: 0,
            initialBitcoinPrice: baseline,
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 100, bitcoin: baseline, realEstate: 100 }
        });
        const gameStateWithoutHoldings = createGameState(macroWithoutHoldings);
        for (let step = 0; step < steps; step += 1) {
            updateBitcoinAdoption(macroWithoutHoldings, gameStateWithoutHoldings);
        }

        const macroWithHoldings = createMacroState({
            bitcoinAdoption: 20,
            btcCirculatingSupply: supply,
            fiatConfidence: 60,
            activeEvents: [],
            cumulativeInflation: 0,
            initialBitcoinPrice: baseline,
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 100, bitcoin: baseline * 1.1, realEstate: 100 }
        });
        const gameStateWithHoldings = createGameState(macroWithHoldings);
        gameStateWithHoldings.companies.set(
            'btc-holder',
            createBitcoinHolder(0.5 * maxGameHoldings)
        );

        for (let step = 0; step < steps; step += 1) {
            updateBitcoinAdoption(macroWithHoldings, gameStateWithHoldings);
        }

        vi.restoreAllMocks();
        expect(macroWithHoldings.bitcoinAdoption).toBeGreaterThan(
            macroWithoutHoldings.bitcoinAdoption
        );
    });
});

describe('updateFiatConfidence', () => {
    it('drops fiat confidence to zero under bitcoin standard', () => {
        const macro = createMacroState({
            monetaryStandard: 'bitcoin',
            fiatConfidence: 50,
            bitcoinAdoption: 100
        });

        updateFiatConfidence(macro);

        expect(macro.fiatConfidence).toBe(0);
    });

    it('applies event effects when still on fiat', () => {
        const macro = createMacroState({
            bitcoinAdoption: 0,
            monetaryStandard: 'fiat',
            inflationRate: 0.03,
            fearIndex: 0,
            politicalStability: 1,
            activeEvents: [
                {
                    id: 'test',
                    name: 'Test',
                    description: '',
                    startDate: new Date(),
                    endDate: null,
                    severity: 1,
                    appliedEffects: [
                        {
                            type: 'fiat_confidence_change',
                            absolute: -100,
                            description: ''
                        }
                    ]
                }
            ]
        });
        const gameState = createGameState(macro, { currentDate: new Date() });

        updateFiatConfidence(macro, gameState);

        expect(macro.fiatConfidence).toBeLessThanOrEqual(10);
    });

    it('erodes fiat confidence more steeply when adoption is already high', () => {
        const macro = createMacroState({
            monetaryStandard: 'fiat',
            bitcoinAdoption: 70,
            inflationRate: 0.03,
            fearIndex: 0,
            politicalStability: 1,
            unemploymentRate: 0.05,
            activeEvents: []
        });
        const gameState = createGameState(macro);
        let totalConfidence = 0;

        for (let run = 0; run < 20; run += 1) {
            macro.fiatConfidence = 80;
            updateFiatConfidence(macro, gameState);
            totalConfidence += macro.fiatConfidence;
        }

        expect(totalConfidence / 20).toBeLessThanOrEqual(60);
    });
});

describe('updateInterestRates', () => {
    it('sets the policy rate to zero under bitcoin standard', () => {
        const macro = createMacroState({
            monetaryStandard: 'bitcoin',
            interestRate: 0.15,
            btcDeflationRate: 0.1,
            inflationRate: -0.1
        });

        updateInterestRates(macro);

        expect(macro.interestRate).toBe(0);
    });
});

describe('updateMarketSentiment', () => {
    it('converges toward fundamental sentiment over many daily steps when noise is zero', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        const macro = createMacroState({
            marketSentiment: 0.2,
            gdpGrowthRate: 0,
            fearIndex: 0,
            unemploymentRate: 0.05,
            interestRate: 0.04,
            expectedInterestRate: 0.04
        });
        for (let i = 0; i < 50; i++) {
            updateMarketSentiment(macro);
        }
        vi.restoreAllMocks();
        expect(macro.marketSentiment).toBeGreaterThanOrEqual(0);
        expect(macro.marketSentiment).toBeLessThanOrEqual(1);
        expect(Math.abs(macro.marketSentiment - 0.5)).toBeLessThan(0.1);
    });
});

describe('mean reversion helpers', () => {
    it('moves fear index toward the baseline when it is high', () => {
        const macro = createMacroState({ fearIndex: 80 });
        updateFearIndexMeanReversion(macro);
        expect(macro.fearIndex).toBeLessThan(80);
        expect(macro.fearIndex).toBeGreaterThanOrEqual(19);
    });

    it('moves political stability back toward the normalized baseline', () => {
        const macro = createMacroState({ politicalStability: 30 });
        updatePoliticalStabilityMeanReversion(macro);
        expect(macro.politicalStability).toBeGreaterThan(30);
        expect(macro.politicalStability).toBeLessThanOrEqual(100);
    });
});
