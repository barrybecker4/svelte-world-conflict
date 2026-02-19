import { describe, it, expect } from 'vitest';
import {
    getBtcScarcityUtilizationPremium,
    getStockRecoveryDailyReturn,
    applyStockExpectedReturnFloor,
    getAssetName,
    decayStructuralRegimeShifts
} from '../MarketUpdater';
import { getEventReturnModifiers } from '../assetReturns';
import type { MacroState, ActiveEvent } from '$lib/game/types';

function makeMacro(overrides: Partial<MacroState> = {}): MacroState {
    return {
        activeEvents: [],
        assetPrices: { stockIndex: 5000, bondIndex: 100, gold: 2800, bitcoin: 90000, realEstate: 400 },
        initialStockIndex: 5000,
        cumulativeInflation: 0,
        ...overrides
    } as MacroState;
}

describe('MarketUpdater - Bitcoin scarcity premium', () => {
    it('returns 0 when utilization below threshold', () => {
        expect(getBtcScarcityUtilizationPremium(0)).toBe(0);
        expect(getBtcScarcityUtilizationPremium(0.2)).toBe(0);
    });

    it('returns moderate premium at 50% utilization', () => {
        const premium = getBtcScarcityUtilizationPremium(0.5);
        expect(premium).toBeGreaterThan(0);
        expect(premium).toBeLessThan(0.2);
    });

    it('returns strong premium at 80% utilization', () => {
        const premium = getBtcScarcityUtilizationPremium(0.8);
        expect(premium).toBeGreaterThan(0.15);
        expect(premium).toBeLessThan(0.6);
    });

    it('returns strongest premium at 100% utilization', () => {
        const premium = getBtcScarcityUtilizationPremium(1.0);
        expect(premium).toBe(1);
    });

    it('increases smoothly with utilization', () => {
        const p25 = getBtcScarcityUtilizationPremium(0.25);
        const p50 = getBtcScarcityUtilizationPremium(0.5);
        const p70 = getBtcScarcityUtilizationPremium(0.7);
        const p90 = getBtcScarcityUtilizationPremium(0.9);
        const p100 = getBtcScarcityUtilizationPremium(1.0);
        expect(p25).toBeLessThanOrEqual(p50);
        expect(p50).toBeLessThanOrEqual(p70);
        expect(p70).toBeLessThanOrEqual(p90);
        expect(p90).toBeLessThanOrEqual(p100);
    });
});

describe('MarketUpdater - Stock index recovery', () => {
    it('returns positive daily return when stock index is depressed and no total-collapse event', () => {
        const macro = makeMacro({
            assetPrices: { stockIndex: 5, bondIndex: 100, gold: 2800, bitcoin: 90000, realEstate: 400 },
            initialStockIndex: 5000,
            cumulativeInflation: 0,
            activeEvents: []
        });
        const dailyReturn = getStockRecoveryDailyReturn(macro, 5);
        expect(dailyReturn).toBeGreaterThan(0);
        expect(dailyReturn).toBeCloseTo((0.12 * (1 - 5 / 1000)) / 365, 5);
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

    it('returns 0 when stock index is not depressed', () => {
        const macro = makeMacro({
            assetPrices: { stockIndex: 3000, bondIndex: 100, gold: 2800, bitcoin: 90000, realEstate: 400 },
            initialStockIndex: 5000,
            cumulativeInflation: 0
        });
        const dailyReturn = getStockRecoveryDailyReturn(macro, 3000);
        expect(dailyReturn).toBe(0);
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
