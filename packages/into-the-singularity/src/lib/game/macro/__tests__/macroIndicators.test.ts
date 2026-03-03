import { describe, it, expect } from 'vitest';
import {
    getMaxUnemploymentCap,
    getMaxGdpGrowthCap,
    updateUnemployment,
    updateInterestRates,
    updateInflation,
    calculateAIWorkforcePercentage,
    calculateAggregateWealth,
    updateGDPGrowth,
    updateBitcoinAdoption,
    updateFiatConfidence,
    checkMonetaryStandardTransition,
    wouldTransitionToBitcoin,
    updateFearIndexMeanReversion,
    updatePoliticalStabilityMeanReversion
} from '../macroIndicators';
import type { MacroState, GameState } from '../../types';
import type { Company } from '../../types';
import { createEmptyPortfolio } from '../../market/investments';
import {
    BTC_AVAILABLE_SUPPLY,
    EXTERNAL_BTC_HOLDING_FRACTION,
    GDP_VELOCITY_AT_BTC_TRANSITION,
    GDP_VELOCITY_MAX_EXTRA_FROM_AI
} from '../../constants/gameConstants';

const BASE_ASSET_PRICES = {
    stockIndex: 100,
    bondIndex: 100,
    gold: 100,
    bitcoin: 100,
    realEstate: 100
};

function macroForGDP(overrides: Partial<MacroState> = {}): MacroState {
    return {
        laborForce: 160_000_000,
        globalAIPopulation: {
            total: 0,
            byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 }
        },
        achievedMilestones: [],
        yearsElapsed: 0,
        unemploymentRate: 0.05,
        previousUnemploymentRate: 0.05,
        unemploymentHistory: [0.05],
        gdpGrowthRate: 0.025,
        effectiveInterestRate: 0.03,
        interestRateHistory: [0.03],
        previousAggregateWealth: 0,
        aggregateWealth: 0,
        wealthChangeRate: 0,
        assetPrices: { ...BASE_ASSET_PRICES },
        globalGdp: 100_000_000_000_000,
        aiProductivityGain: 0,
        ...overrides
    } as unknown as MacroState;
}

function minimalMacro(overrides: Partial<MacroState> = {}): MacroState {
    return {
        laborForce: 160_000_000,
        globalAIPopulation: {
            total: 0,
            byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 }
        },
        achievedMilestones: [],
        unemploymentRate: 0.05,
        previousUnemploymentRate: 0.05,
        unemploymentHistory: [0.05],
        gdpGrowthRate: 0.025,
        ...overrides
    } as unknown as MacroState;
}

function minimalGameState(macro: MacroState): GameState {
    return {
        macro,
        config: {} as GameState['config'],
        companies: new Map(),
        events: [],
        eventLog: [],
        proposals: new Map(),
        alliances: [],
        techMilestones: [],
        currentDate: new Date(),
        tickCount: 0,
        timeControl: {} as GameState['timeControl'],
        macroHistory: []
    };
}

describe('getMaxUnemploymentCap', () => {
    it('returns 0.50 when AI workforce share is zero', () => {
        const macro = minimalMacro({
            globalAIPopulation: { total: 0, byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 } }
        });
        expect(calculateAIWorkforcePercentage(macro)).toBe(0);
        expect(getMaxUnemploymentCap(macro)).toBe(0.5);
    });

    it('returns up to 0.95 when AI workforce dominates', () => {
        const macro = minimalMacro({
            laborForce: 1_000_000,
            globalAIPopulation: {
                total: 50_000_000,
                byTier: { assistant: 0, worker: 50_000_000, manager: 0, executive: 0 }
            }
        });
        const pct = calculateAIWorkforcePercentage(macro);
        expect(pct).toBeGreaterThan(0.9);
        const cap = getMaxUnemploymentCap(macro);
        expect(cap).toBeGreaterThanOrEqual(0.9);
        expect(cap).toBeLessThanOrEqual(1);
    });

    it('caps at 1.0 when AI workforce is 100%', () => {
        const macro = minimalMacro({
            laborForce: 1,
            globalAIPopulation: {
                total: 1_000_000_000,
                byTier: { assistant: 0, worker: 1_000_000_000, manager: 0, executive: 0 }
            }
        });
        expect(getMaxUnemploymentCap(macro)).toBeLessThanOrEqual(1);
    });
});

describe('updateUnemployment', () => {
    it('clamps unemployment to 50% when AI share is low and raw value would exceed', () => {
        const macro = minimalMacro({
            unemploymentRate: 0.05,
            previousUnemploymentRate: 0.05,
            unemploymentHistory: [0.05],
            gdpGrowthRate: -0.2,
            globalAIPopulation: { total: 0, byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 } }
        });
        const gameState = minimalGameState(macro);
        updateUnemployment(macro, gameState);
        expect(macro.unemploymentRate).toBeLessThanOrEqual(0.5);
    });

    it('allows unemployment above 50% when AI workforce share is high', () => {
        const macro = minimalMacro({
            laborForce: 1_000_000,
            globalAIPopulation: {
                total: 1_000_000_000,
                byTier: { assistant: 0, worker: 1_000_000_000, manager: 0, executive: 0 }
            },
            unemploymentRate: 0.05,
            previousUnemploymentRate: 0.05,
            unemploymentHistory: [0.05],
            gdpGrowthRate: -0.05
        });
        const gameState = minimalGameState(macro);
        updateUnemployment(macro, gameState);
        expect(getMaxUnemploymentCap(macro)).toBeGreaterThan(0.5);
        expect(macro.unemploymentRate).toBeGreaterThan(0.5);
    });

    it('keeps unemployment at least at floor 0.02', () => {
        const macro = minimalMacro({
            gdpGrowthRate: 0.2,
            globalAIPopulation: { total: 0, byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 } }
        });
        const gameState = minimalGameState(macro);
        updateUnemployment(macro, gameState);
        expect(macro.unemploymentRate).toBeGreaterThanOrEqual(0.02);
    });
});

describe('updateGDPGrowth', () => {
    it('yields higher gdpGrowthRate with milestones and AI gain than with none', () => {
        const baseline = macroForGDP();
        updateGDPGrowth(baseline);
        const rateWithNoTech = baseline.gdpGrowthRate;

        const withTech = macroForGDP({
            achievedMilestones: ['fusion', 'ai_workers_viable', 'advanced_batteries'],
            yearsElapsed: 5,
            aiProductivityGain: 0.04
        });
        updateGDPGrowth(withTech);
        expect(withTech.gdpGrowthRate).toBeGreaterThan(rateWithNoTech);
    });

    it('increases globalGdp meaningfully over multiple quarters with tech bias', () => {
        const macro = macroForGDP({
            achievedMilestones: ['fusion', 'ai_workers_viable'],
            yearsElapsed: 3,
            aiProductivityGain: 0.03
        });
        const initialGdp = macro.globalGdp ?? 100_000_000_000_000;
        for (let q = 0; q < 8; q++) {
            macro.previousAggregateWealth = macro.aggregateWealth ?? 0;
            updateGDPGrowth(macro);
        }
        expect(macro.globalGdp).toBeGreaterThan(initialGdp * 1.05);
    });

    it('caps globalGdpBtc at allocableSupply * effectiveVelocity under Bitcoin standard', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const allocableSupply = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const macro = macroForGDP({
            monetaryStandard: 'bitcoin',
            globalGdpBtc: 1e12,
            btcCirculatingSupply: supply,
            laborForce: 160_000_000,
            globalAIPopulation: {
                total: 80_000_000,
                byTier: { assistant: 0, worker: 80_000_000, manager: 0, executive: 0 }
            }
        }) as MacroState;
        const aiShare = calculateAIWorkforcePercentage(macro);
        const effectiveVelocity =
            GDP_VELOCITY_AT_BTC_TRANSITION + GDP_VELOCITY_MAX_EXTRA_FROM_AI * Math.sqrt(aiShare);
        const maxGdpBtc = allocableSupply * effectiveVelocity;

        macro.previousAggregateWealth = macro.aggregateWealth ?? 0;
        updateGDPGrowth(macro);

        expect(macro.globalGdpBtc).toBeLessThanOrEqual(maxGdpBtc * 1.001);
        expect(macro.globalGdpBtc).toBeGreaterThan(0);
    });
});

describe('updateBitcoinAdoption', () => {
    const supply = BTC_AVAILABLE_SUPPLY;
    const maxGameHoldings = supply * 0.25;

    it('increases adoption more when company BTC holdings are high', () => {
        const steps = 200;
        const initialAdoption = 20;

        const macroZero = minimalMacro({
            bitcoinAdoption: initialAdoption,
            btcCirculatingSupply: supply,
            fiatConfidence: 60,
            activeEvents: []
        }) as MacroState;
        const gameStateZero = minimalGameState(macroZero);
        for (let i = 0; i < steps; i++) {
            updateBitcoinAdoption(macroZero, gameStateZero);
        }
        const adoptionAfterZero = macroZero.bitcoinAdoption;

        const macroHigh = minimalMacro({
            bitcoinAdoption: initialAdoption,
            btcCirculatingSupply: supply,
            fiatConfidence: 60,
            activeEvents: []
        }) as MacroState;
        const gameStateHigh = minimalGameState(macroHigh);
        const companyWithBtc: Company = {
            id: 'btc-holder',
            name: 'BTC Holder',
            founderId: 'p1',
            industry: 'ai_ml',
            location: 'san_francisco',
            status: 'active',
            portfolio: { ...createEmptyPortfolio(), bitcoin: 0.5 * maxGameHoldings },
            cash: 0,
            creditLine: 0,
            creditUsed: 0,
            totalDebt: 0,
            dailyRevenue: 0,
            dailyCosts: { payroll: 0, aiServices: 0, infrastructure: 0, debtService: 0, rdSpend: 0, marketingSpend: 0, total: 0 },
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
            weeklyBudget: { rdPercent: 0, marketingPercent: 0, engineeringPercent: 0, manufacturingPercent: 0, aiPayrollPercent: 0, hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 }, investmentOrders: [], loanRequest: 0, loanRepayment: 0 },
            weeklyBudgetRemaining: 0,
            techState: { cumulativeRDSpend: 0, rdEfficiency: 1, milestoneProgress: new Map(), unlockedMilestones: [], firstMoverBonuses: new Map(), rdFocus: null, unlockedPatents: [], patentProgress: new Map() },
            humanityMetrics: { techAcceleration: 0, jobsCreatedNet: 0, ubiContributions: 0, carbonNeutrality: 0 }
        } as unknown as Company;
        gameStateHigh.companies.set(companyWithBtc.id, companyWithBtc);
        for (let i = 0; i < steps; i++) {
            updateBitcoinAdoption(macroHigh, gameStateHigh);
        }
        const adoptionAfterHigh = macroHigh.bitcoinAdoption;

        expect(adoptionAfterHigh).toBeGreaterThan(adoptionAfterZero);
    });
});

describe('calculateAggregateWealth', () => {
    it('sums asset price contributions with household share weights', () => {
        const macro = minimalMacro({
            assetPrices: {
                stockIndex: 100,
                bondIndex: 100,
                gold: 100,
                bitcoin: 100,
                realEstate: 100
            }
        }) as MacroState;
        const wealth = calculateAggregateWealth(macro);
        expect(wealth).toBeGreaterThan(0);
        expect(wealth).toBe((100 * 0.5 + 100 * 0.3 + 100 * 0.8 + 100 * 0.2 + 100 * 0.2) * 1_000_000);
    });
});

describe('updateInflation', () => {
    it('under bitcoin standard sets btcDeflationRate = g/(1+g) for 100% growth', () => {
        const macro = minimalMacro({
            monetaryStandard: 'bitcoin',
            gdpGrowthRate: 1
        }) as MacroState;
        updateInflation(macro);
        expect(macro.btcDeflationRate).toBe(0.5);
        expect(macro.inflationRate).toBe(-0.5);
    });

    it('under bitcoin standard sets btcDeflationRate = g/(1+g) for 20% growth', () => {
        const macro = minimalMacro({
            monetaryStandard: 'bitcoin',
            gdpGrowthRate: 0.2
        }) as MacroState;
        updateInflation(macro);
        expect(macro.btcDeflationRate).toBeCloseTo(0.2 / 1.2, 10);
        expect(macro.inflationRate).toBeCloseTo(-0.2 / 1.2, 10);
    });

    it('under bitcoin standard gives negative deflation (inflation) when GDP growth is negative', () => {
        const macro = minimalMacro({
            monetaryStandard: 'bitcoin',
            gdpGrowthRate: -0.05
        }) as MacroState;
        updateInflation(macro);
        expect(macro.btcDeflationRate).toBeCloseTo(-0.05 / 0.95, 10);
        expect(macro.btcDeflationRate).toBeLessThan(0);
        expect(macro.inflationRate).toBeGreaterThan(0);
    });

    it('under transitional allows runaway inflation when fiat confidence is low', () => {
        const macro = minimalMacro({
            monetaryStandard: 'transitional',
            fiatConfidence: 0,
            gdpGrowthRate: 0.02
        }) as MacroState;
        updateInflation(macro);
        expect(macro.btcDeflationRate).toBe(0);
        expect(macro.inflationRate).toBeGreaterThan(0.08);
    });
});

describe('getMaxGdpGrowthCap', () => {
    it('returns 0.10 base when no AI workforce or milestones', () => {
        const macro = minimalMacro({
            globalAIPopulation: { total: 0, byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 } },
            achievedMilestones: []
        });
        expect(getMaxGdpGrowthCap(macro)).toBe(0.1);
    });

    it('increases with singularity milestones', () => {
        const none = minimalMacro({ achievedMilestones: [] });
        const withAgi = minimalMacro({ achievedMilestones: ['agi'] });
        expect(getMaxGdpGrowthCap(withAgi)).toBeGreaterThan(getMaxGdpGrowthCap(none));
    });
});

describe('updateFiatConfidence', () => {
    it('sets fiat confidence to 0 when monetary standard is bitcoin', () => {
        const macro = minimalMacro({
            monetaryStandard: 'bitcoin',
            fiatConfidence: 50,
            bitcoinAdoption: 100
        }) as MacroState;
        updateFiatConfidence(macro);
        expect(macro.fiatConfidence).toBe(0);
    });

    it('applies event effects from appliedEffects once when not bitcoin standard', () => {
        const macro = minimalMacro({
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
                    appliedEffects: [{ type: 'fiat_confidence_change', absolute: -100, description: '' }]
                }
            ]
        }) as MacroState;
        const gameState = minimalGameState(macro);
        gameState.currentDate = new Date();
        updateFiatConfidence(macro, gameState);
        expect(macro.fiatConfidence).toBeLessThanOrEqual(10);
    });

    it('erodes fiat confidence more steeply when adoption > 50%', () => {
        const macro = minimalMacro({
            monetaryStandard: 'fiat',
            bitcoinAdoption: 70,
            inflationRate: 0.03,
            fearIndex: 0,
            politicalStability: 1,
            unemploymentRate: 0.05,
            activeEvents: []
        }) as MacroState;
        const gameState = minimalGameState(macro);
        let sum = 0;
        const runs = 20;
        for (let i = 0; i < runs; i++) {
            macro.fiatConfidence = 80;
            updateFiatConfidence(macro, gameState);
            sum += macro.fiatConfidence;
        }
        const mean = sum / runs;
        expect(mean).toBeLessThanOrEqual(60);
    });
});

describe('checkMonetaryStandardTransition', () => {
    it('transitions to transitional when bitcoin adoption > 30 or fiat confidence < 60', () => {
        const macro = minimalMacro({
            monetaryStandard: 'fiat',
            bitcoinAdoption: 35,
            fiatConfidence: 70
        }) as MacroState;
        const gameState = minimalGameState(macro);
        checkMonetaryStandardTransition(macro, gameState);
        expect(macro.monetaryStandard).toBe('transitional');
    });

    it('stays transitional when adoption > 60 and fiat confidence < 40 (bitcoin_standard fires via cascade six months later)', () => {
        const macro = minimalMacro({
            monetaryStandard: 'fiat',
            bitcoinAdoption: 65,
            fiatConfidence: 35
        }) as MacroState;
        const gameState = minimalGameState(macro);
        checkMonetaryStandardTransition(macro, gameState);
        expect(macro.monetaryStandard).toBe('transitional');
        expect(macro.fiatConfidence).toBe(0);
    });

    it('stays transitional when adoption >= 99 (bitcoin_standard fires via cascade six months later)', () => {
        const macro = minimalMacro({
            monetaryStandard: 'transitional',
            bitcoinAdoption: 100,
            fiatConfidence: 49.3
        }) as MacroState;
        const gameState = minimalGameState(macro);
        checkMonetaryStandardTransition(macro, gameState);
        expect(macro.monetaryStandard).toBe('transitional');
        expect(macro.fiatConfidence).toBe(0);
    });

    it('wouldTransitionToBitcoin returns true when adoption/confidence threshold met', () => {
        expect(wouldTransitionToBitcoin(minimalMacro({ bitcoinAdoption: 99, fiatConfidence: 50 }) as MacroState)).toBe(true);
        expect(wouldTransitionToBitcoin(minimalMacro({ bitcoinAdoption: 65, fiatConfidence: 35 }) as MacroState)).toBe(true);
        expect(wouldTransitionToBitcoin(minimalMacro({ bitcoinAdoption: 50, fiatConfidence: 40 }) as MacroState)).toBe(false);
    });

    it('preserves bitcoin standard once set by bitcoin_standard event', () => {
        const macro = minimalMacro({
            monetaryStandard: 'bitcoin',
            bitcoinAdoption: 100,
            fiatConfidence: 0
        }) as MacroState;
        const gameState = minimalGameState(macro);
        checkMonetaryStandardTransition(macro, gameState);
        expect(macro.monetaryStandard).toBe('bitcoin');
    });
});

describe('updateInterestRates', () => {
    it('sets interest rate to 0 under bitcoin standard', () => {
        const macro = minimalMacro({
            monetaryStandard: 'bitcoin',
            interestRate: 0.15,
            btcDeflationRate: 0.1,
            inflationRate: -0.1
        }) as MacroState;
        updateInterestRates(macro);
        expect(macro.interestRate).toBe(0);
    });
});

describe('mean reversion (fear index and political stability)', () => {
    it('moves fear index toward baseline 20 when above baseline', () => {
        const macro = minimalMacro({ fearIndex: 80 }) as MacroState;
        updateFearIndexMeanReversion(macro);
        expect(macro.fearIndex).toBeLessThan(80);
        expect(macro.fearIndex).toBeGreaterThanOrEqual(19);
    });

    it('moves fear index toward baseline 20 when below baseline', () => {
        const macro = minimalMacro({ fearIndex: 5 }) as MacroState;
        updateFearIndexMeanReversion(macro);
        expect(macro.fearIndex).toBeGreaterThan(5);
        expect(macro.fearIndex).toBeLessThanOrEqual(21);
    });

    it('moves political stability (0-1) toward 0.8 when low', () => {
        const macro = minimalMacro({ politicalStability: 0.3 }) as MacroState;
        updatePoliticalStabilityMeanReversion(macro);
        expect(macro.politicalStability).toBeGreaterThan(0.3);
        expect(macro.politicalStability).toBeLessThanOrEqual(1);
    });

    it('moves political stability (0-100) toward 80 when low', () => {
        const macro = minimalMacro({ politicalStability: 30 }) as MacroState;
        updatePoliticalStabilityMeanReversion(macro);
        expect(macro.politicalStability).toBeGreaterThan(30);
        expect(macro.politicalStability).toBeLessThanOrEqual(100);
    });
});
