import { describe, it, expect, vi } from 'vitest';
import {
    getStockRecoveryDailyReturn,
    applyStockExpectedReturnFloor,
    applyDepressedStockNetDailyReturnFloor,
    getAssetName,
    decayStructuralRegimeShifts,
    updateMarketPrices
} from '../MarketUpdater';
import {
    getEventReturnModifiers,
    STOCK_DEPRESSED_RECOVERY_REAL_FLOOR,
    applyBitcoinDepressedDailyReturnFloor
} from '../assetReturns';
import { applyEventEffect } from '#lib/game/events/eventEffectHandlers.js';
import type { MacroState, ActiveEvent } from '#lib/game/types.js';

function makeMacro(overrides: Partial<MacroState> = {}): MacroState {
    return {
        activeEvents: [],
        gdpGrowthRate: 0.025,
        globalGdp: 100_000_000_000_000,
        inflationRate: 0.03,
        interestRate: 0.05,
        unemploymentRate: 0.05,
        debtToGdp: 1.0,
        marketSentiment: 0.5,
        fearIndex: 20,
        monetaryStandard: 'fiat',
        fiatConfidence: 95,
        bitcoinAdoption: 1,
        yearsElapsed: 0,
        laborForce: 160_000_000,
        globalPopulation: 8_000_000_000,
        politicalStability: 0.8,
        assetPrices: { stockIndex: 5000, bondIndex: 100, gold: 2800, bitcoin: 90000, realEstate: 400 },
        initialBitcoinPrice: 90000,
        initialGoldPrice: 2800,
        initialRealEstateIndex: 400,
        initialStockIndex: 5000,
        cumulativeInflation: 0,
        assetCorrelations: {
            stockBond: -0.3,
            stockGold: -0.2,
            stockBitcoin: 0.4,
            stockRealEstate: 0.6,
            bondGold: 0.3,
            bondBitcoin: -0.2,
            bondRealEstate: -0.4,
            goldBitcoin: 0.1,
            goldRealEstate: 0,
            bitcoinRealEstate: 0.1
        },
        ...overrides
    } as MacroState;
}

describe('MarketUpdater - Stock index recovery', () => {
    it('returns positive daily return when stock index is materially below baseline', () => {
        const macro = makeMacro({
            assetPrices: { stockIndex: 2500, bondIndex: 100, gold: 2800, bitcoin: 90000, realEstate: 400 },
            initialStockIndex: 5000,
            cumulativeInflation: 0,
            activeEvents: []
        });
        const dailyReturn = getStockRecoveryDailyReturn(macro, 2500);
        expect(dailyReturn).toBeGreaterThan(0);
    });

    it('returns 0 when total-collapse event is active', () => {
        const macro = makeMacro({
            assetPrices: { stockIndex: 0.01, bondIndex: 100, gold: 2800, bitcoin: 90000, realEstate: 400 },
            initialStockIndex: 5000,
            cumulativeInflation: 0,
            activeEvents: [
                {
                    id: 'nuclear_war_collapse',
                    name: '',
                    description: '',
                    startDate: new Date(),
                    endDate: new Date(Date.now() + 1e9),
                    severity: 5,
                    appliedEffects: []
                } as ActiveEvent
            ]
        });
        const dailyReturn = getStockRecoveryDailyReturn(macro, 0.01);
        expect(dailyReturn).toBe(0);
    });

    it('returns 0 when stock index is at baseline', () => {
        const macro = makeMacro({
            assetPrices: { stockIndex: 5000, bondIndex: 100, gold: 2800, bitcoin: 90000, realEstate: 400 },
            initialStockIndex: 5000,
            cumulativeInflation: 0
        });
        const dailyReturn = getStockRecoveryDailyReturn(macro, 5000);
        expect(dailyReturn).toBe(0);
    });

    it('returns 0 when stock index is above baseline', () => {
        const macro = makeMacro({
            assetPrices: { stockIndex: 5500, bondIndex: 100, gold: 2800, bitcoin: 90000, realEstate: 400 },
            initialStockIndex: 5000,
            cumulativeInflation: 0
        });
        const dailyReturn = getStockRecoveryDailyReturn(macro, 5500);
        expect(dailyReturn).toBe(0);
    });

    it('returns stronger recovery at deeper drawdowns', () => {
        const macro = makeMacro({
            initialStockIndex: 5000,
            cumulativeInflation: 0,
            activeEvents: []
        });
        const moderateDrawdown = getStockRecoveryDailyReturn(macro, 4200);
        const deepDrawdown = getStockRecoveryDailyReturn(macro, 2500);
        expect(moderateDrawdown).toBeGreaterThan(0);
        expect(deepDrawdown).toBeGreaterThan(moderateDrawdown);
    });

    it('still returns positive recovery under non-collapse active events', () => {
        const now = new Date();
        const macro = makeMacro({
            assetPrices: { stockIndex: 2800, bondIndex: 100, gold: 2800, bitcoin: 90000, realEstate: 400 },
            initialStockIndex: 5000,
            cumulativeInflation: 0,
            activeEvents: [
                {
                    id: 'flash_crash_stocks',
                    name: '',
                    description: '',
                    startDate: now,
                    endDate: new Date(now.getTime() + 5 * 86400000),
                    severity: 4,
                    appliedEffects: []
                } as ActiveEvent
            ]
        });
        const dailyReturn = getStockRecoveryDailyReturn(macro, 2800);
        expect(dailyReturn).toBeGreaterThan(0);
    });
});

describe('MarketUpdater - Stock expected return floor', () => {
    it('floors expected return at inflation + 1% when no total-collapse event', () => {
        const macro = makeMacro({ inflationRate: 0.03, activeEvents: [] }) as MacroState;
        const rawReturn = -0.2;
        const result = applyStockExpectedReturnFloor(rawReturn, macro);
        expect(result).toBe(0.04); // 0.03 + 0.01
    });

    it('does not apply floor when total-collapse event is active', () => {
        const macro = makeMacro({
            inflationRate: 0.03,
            activeEvents: [
                {
                    id: 'nuclear_war_collapse',
                    name: '',
                    description: '',
                    startDate: new Date(),
                    endDate: new Date(Date.now() + 1e9),
                    severity: 5,
                    appliedEffects: []
                } as ActiveEvent
            ]
        }) as MacroState;
        const rawReturn = -0.2;
        const result = applyStockExpectedReturnFloor(rawReturn, macro);
        expect(result).toBe(-0.2);
    });

    it('leaves expected return unchanged when already above floor', () => {
        const macro = makeMacro({ inflationRate: 0.02, activeEvents: [] }) as MacroState;
        const rawReturn = 0.1;
        const result = applyStockExpectedReturnFloor(rawReturn, macro);
        expect(result).toBe(0.1);
    });
});

describe('MarketUpdater - Gold and Bitcoin base return', () => {
    it('gold and bitcoin asset names are defined', () => {
        expect(getAssetName('gold')).toBe('Gold');
        expect(getAssetName('bitcoin')).toBe('Bitcoin');
    });
});

describe('MarketUpdater - decayStructuralRegimeShifts', () => {
    it('decrements remainingYears and removes entry when 0', () => {
        const macro = makeMacro({
            structuralRegimeShifts: {
                ev1: {
                    decayRate: 0.1,
                    remainingYears: 1,
                    durationYears: 2,
                    assetMultipliers: { stock_index: -0.01 }
                }
            }
        }) as MacroState;
        decayStructuralRegimeShifts(macro);
        expect(macro.structuralRegimeShifts?.['ev1']).toBeUndefined();
    });

    it('decays assetMultipliers when remainingYears > 0', () => {
        const macro = makeMacro({
            structuralRegimeShifts: {
                ev1: {
                    decayRate: 0.2,
                    remainingYears: 2,
                    durationYears: 3,
                    assetMultipliers: { stock_index: -0.02 }
                }
            }
        }) as MacroState;
        decayStructuralRegimeShifts(macro);
        expect(macro.structuralRegimeShifts?.['ev1']?.remainingYears).toBe(1);
        expect(macro.structuralRegimeShifts?.['ev1']?.assetMultipliers.stock_index).toBeCloseTo(-0.016, 10);
    });
});

describe('MarketUpdater - applyDepressedStockNetDailyReturnFloor', () => {
    it('floors net daily return at (inflation + real floor) when stock is depressed and no total-collapse', () => {
        const macro = makeMacro({
            inflationRate: 0.06,
            initialStockIndex: 5000,
            cumulativeInflation: 0,
            activeEvents: []
        }) as MacroState;
        const currentPrice = 2000;
        const dailyReturnWithEventPenalty = -0.0003;
        const result = applyDepressedStockNetDailyReturnFloor(dailyReturnWithEventPenalty, macro, currentPrice);
        const minDaily = (0.06 + STOCK_DEPRESSED_RECOVERY_REAL_FLOOR) / 365;
        expect(result).toBeGreaterThanOrEqual(minDaily);
        expect(result).toBeCloseTo(minDaily, 10);
    });

    it('does not apply floor when total-collapse event is active', () => {
        const macro = makeMacro({
            inflationRate: 0.06,
            initialStockIndex: 5000,
            cumulativeInflation: 0,
            activeEvents: [
                {
                    id: 'nuclear_war_collapse',
                    name: '',
                    description: '',
                    startDate: new Date(),
                    endDate: new Date(Date.now() + 1e9),
                    severity: 5,
                    appliedEffects: []
                } as ActiveEvent
            ]
        }) as MacroState;
        const currentPrice = 2000;
        const negativeReturn = -0.0005;
        const result = applyDepressedStockNetDailyReturnFloor(negativeReturn, macro, currentPrice);
        expect(result).toBe(negativeReturn);
    });

    it('applies weaker floor (inflation + 0.5% real) when price ratio is at or above 100% of baseline', () => {
        const macro = makeMacro({
            inflationRate: 0.06,
            initialStockIndex: 5000,
            cumulativeInflation: 0,
            activeEvents: []
        }) as MacroState;
        const currentPrice = 5500;
        const dailyReturn = -0.0002;
        const result = applyDepressedStockNetDailyReturnFloor(dailyReturn, macro, currentPrice);
        const minDailyAboveBaseline = (0.06 + 0.005) / 365;
        expect(result).toBeGreaterThanOrEqual(minDailyAboveBaseline);
        expect(result).toBeCloseTo(minDailyAboveBaseline, 10);
    });
});

describe('MarketUpdater - applyBitcoinDepressedDailyReturnFloor', () => {
    it('floors daily return when BTC is below 98% of inflation-adjusted baseline (fiat)', () => {
        const macro = makeMacro({
            monetaryStandard: 'fiat',
            inflationRate: 0.03,
            initialBitcoinPrice: 80_000,
            cumulativeInflation: 0
        }) as MacroState;
        const currentPrice = 50_000;
        const negativeDaily = -0.001;
        const result = applyBitcoinDepressedDailyReturnFloor(negativeDaily, macro, currentPrice);
        const minDaily = (0.03 + 0.02) / 365;
        expect(result).toBeGreaterThanOrEqual(minDaily);
        expect(result).toBeCloseTo(minDaily, 8);
    });

    it('applies stronger floor when BTC is deeply depressed (below 50% of baseline)', () => {
        const macro = makeMacro({
            monetaryStandard: 'fiat',
            inflationRate: 0.03,
            initialBitcoinPrice: 80_000,
            cumulativeInflation: 0
        }) as MacroState;
        const currentPrice = 30_000;
        const negativeDaily = -0.002;
        const result = applyBitcoinDepressedDailyReturnFloor(negativeDaily, macro, currentPrice);
        const minDaily = (0.03 + 0.22) / 365;
        expect(result).toBeGreaterThanOrEqual(minDaily);
        expect(result).toBeCloseTo(minDaily, 8);
    });

    it('applies strongest floor when BTC is crash-level (below 20% of baseline)', () => {
        const macro = makeMacro({
            monetaryStandard: 'fiat',
            inflationRate: 0.03,
            initialBitcoinPrice: 80_000,
            cumulativeInflation: 0
        }) as MacroState;
        const currentPrice = 10_000;
        const negativeDaily = -0.003;
        const result = applyBitcoinDepressedDailyReturnFloor(negativeDaily, macro, currentPrice);
        const minDaily = (0.03 + 0.35) / 365;
        expect(result).toBeGreaterThanOrEqual(minDaily);
        expect(result).toBeCloseTo(minDaily, 8);
    });

    it('does not change daily return when BTC is at or above baseline', () => {
        const macro = makeMacro({
            monetaryStandard: 'fiat',
            initialBitcoinPrice: 80_000,
            cumulativeInflation: 0
        }) as MacroState;
        const currentPrice = 80_000;
        const dailyReturn = -0.0001;
        const result = applyBitcoinDepressedDailyReturnFloor(dailyReturn, macro, currentPrice);
        expect(result).toBe(dailyReturn);
    });

    it('does not apply floor under Bitcoin standard', () => {
        const macro = makeMacro({
            monetaryStandard: 'bitcoin',
            initialBitcoinPrice: 80_000,
            cumulativeInflation: 0
        }) as MacroState;
        const currentPrice = 20_000;
        const negativeDaily = -0.001;
        const result = applyBitcoinDepressedDailyReturnFloor(negativeDaily, macro, currentPrice);
        expect(result).toBe(negativeDaily);
    });
});

describe('MarketUpdater - getEventReturnModifiers', () => {
    it('returns 0 when no active events', () => {
        const macro = makeMacro({ activeEvents: [] }) as MacroState;
        expect(getEventReturnModifiers('stock_index', macro, new Date())).toBe(0);
    });

    it('returns 0 for expired event', () => {
        const past = new Date(Date.now() - 86400000);
        const macro = makeMacro({
            activeEvents: [
                {
                    id: 'market_crash',
                    name: '',
                    description: '',
                    startDate: past,
                    endDate: past,
                    severity: 5,
                    appliedEffects: []
                } as ActiveEvent
            ]
        }) as MacroState;
        expect(getEventReturnModifiers('stock_index', macro, new Date())).toBe(0);
    });
});

describe('MarketUpdater - Bitcoin standard', () => {
    it('applies bond duration impact from macro previous interest rate on first tick', () => {
        const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.5);
        const macro = makeMacro({
            interestRate: 0.06,
            previousInterestRateForMarketPricing: 0.05,
            assetPrices: { stockIndex: 5000, bondIndex: 100, gold: 2800, bitcoin: 90000, realEstate: 400 }
        }) as MacroState;

        updateMarketPrices(macro, new Date());
        randomSpy.mockRestore();

        expect(macro.assetPrices.bondIndex).toBeLessThan(93);
        expect(macro.previousInterestRateForMarketPricing).toBe(0.06);
    });

    it('does not apply bond duration impact when previous interest rate is missing', () => {
        const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.5);
        const macro = makeMacro({
            interestRate: 0.06,
            previousInterestRateForMarketPricing: undefined,
            assetPrices: { stockIndex: 5000, bondIndex: 100, gold: 2800, bitcoin: 90000, realEstate: 400 }
        }) as MacroState;

        updateMarketPrices(macro, new Date());
        randomSpy.mockRestore();

        expect(macro.assetPrices.bondIndex).toBeGreaterThan(99);
        expect(macro.previousInterestRateForMarketPricing).toBe(0.06);
    });

    it('does not update bitcoin price when monetaryStandard is bitcoin', () => {
        const btcPrice = 95_000;
        const macro = makeMacro({
            monetaryStandard: 'bitcoin',
            fearIndex: 20,
            inflationRate: 0.02,
            assetPrices: { stockIndex: 5000, bondIndex: 100, gold: 2800, bitcoin: btcPrice, realEstate: 400 },
            assetCorrelations: {
                stockBond: -0.3,
                stockGold: -0.2,
                stockBitcoin: 0.4,
                stockRealEstate: 0.6,
                bondGold: 0.3,
                bondBitcoin: -0.2,
                bondRealEstate: -0.4,
                goldBitcoin: 0.1,
                goldRealEstate: 0,
                bitcoinRealEstate: 0.1
            }
        }) as MacroState;
        updateMarketPrices(macro, new Date());
        expect(macro.assetPrices.bitcoin).toBe(btcPrice);
    });

    it('does not pin gold/real-estate to 0.01 BTC after transition', () => {
        const macro = makeMacro({
            monetaryStandard: 'bitcoin',
            fearIndex: 20,
            gdpGrowthRate: 0.02,
            unemploymentRate: 0.05,
            inflationRate: 0.02,
            debtToGdp: 1,
            fiatConfidence: 50,
            marketSentiment: 0.5,
            politicalStability: 50,
            bitcoinAdoption: 40,
            cumulativeInflation: 0,
            yearsElapsed: 0,
            assetPrices: {
                stockIndex: 0.001,
                bondIndex: 100,
                gold: 0.001,
                bitcoin: 95_000,
                realEstate: 0.001
            },
            assetPricesAtBtcTransition: {
                stockIndex: 0.001,
                bondIndex: 100,
                gold: 0.001,
                realEstate: 0.001
            },
            assetCorrelations: {
                stockBond: -0.3,
                stockGold: -0.2,
                stockBitcoin: 0.4,
                stockRealEstate: 0.6,
                bondGold: 0.3,
                bondBitcoin: -0.2,
                bondRealEstate: -0.4,
                goldBitcoin: 0.1,
                goldRealEstate: 0,
                bitcoinRealEstate: 0.1
            }
        }) as MacroState;
        updateMarketPrices(macro, new Date());
        expect(macro.assetPrices.gold).toBeGreaterThan(0);
        expect(macro.assetPrices.gold).toBeLessThan(0.01);
        expect(macro.assetPrices.realEstate).toBeGreaterThan(0);
        expect(macro.assetPrices.realEstate).toBeLessThan(0.01);
    });

    it('keeps gold transmutation drop below 0.01 BTC after market updates', () => {
        const macro = makeMacro({
            monetaryStandard: 'bitcoin',
            fearIndex: 20,
            gdpGrowthRate: 0.02,
            unemploymentRate: 0.05,
            inflationRate: 0.02,
            debtToGdp: 1,
            fiatConfidence: 50,
            marketSentiment: 0.5,
            politicalStability: 50,
            bitcoinAdoption: 40,
            cumulativeInflation: 0,
            yearsElapsed: 0,
            assetPrices: {
                stockIndex: 0.05,
                bondIndex: 100,
                gold: 0.01,
                bitcoin: 95_000,
                realEstate: 0.05
            },
            assetPricesAtBtcTransition: {
                stockIndex: 0.05,
                bondIndex: 100,
                gold: 0.01,
                realEstate: 0.05
            },
            assetCorrelations: {
                stockBond: -0.3,
                stockGold: -0.2,
                stockBitcoin: 0.4,
                stockRealEstate: 0.6,
                bondGold: 0.3,
                bondBitcoin: -0.2,
                bondRealEstate: -0.4,
                goldBitcoin: 0.1,
                goldRealEstate: 0,
                bitcoinRealEstate: 0.1
            }
        }) as MacroState;
        applyEventEffect(
            { type: 'asset_price_change', target: 'gold', factor: 0.1, description: 'Gold price drops 90%' },
            macro
        );
        applyEventEffect(
            { type: 'gold_baseline_to_current', description: 'Gold baseline set to new price so it does not recover' },
            macro
        );
        updateMarketPrices(macro, new Date());
        expect(macro.assetPrices.gold).toBeGreaterThan(0);
        expect(macro.assetPrices.gold).toBeLessThan(0.01);
    });
});
