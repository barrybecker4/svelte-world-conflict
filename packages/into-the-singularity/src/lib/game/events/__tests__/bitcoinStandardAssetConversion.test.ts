import { describe, it, expect } from 'vitest';
import {
    convertAssetPricesToBitcoinAtTransition,
    triggerBitcoinStandardEvent
} from '#lib/game/events/processor/bitcoinStandard.js';
import type { GameState, MacroState } from '#lib/game/types.js';
import { makeCompany } from '#lib/game/company/testUtils/factories.js';

describe('convertAssetPricesToBitcoinAtTransition', () => {
    it('throws when macro.assetPrices is missing', () => {
        const macro = {
            assetPrices: undefined
        } as unknown as MacroState;

        expect(() => convertAssetPricesToBitcoinAtTransition(macro, 50_000)).toThrow(
            'Bitcoin standard transition requires macro.assetPrices'
        );
    });

    it('converts denominated asset prices when assetPrices exists', () => {
        const macro = {
            assetPrices: {
                stockIndex: 100,
                bondIndex: 100,
                gold: 2000,
                bitcoin: 50_000,
                realEstate: 400
            }
        } as unknown as MacroState;

        convertAssetPricesToBitcoinAtTransition(macro, 50_000);

        const bitcoinPerDollar = 1 / 50_000;
        expect(macro.assetPrices!.stockIndex).toBeCloseTo(100 * bitcoinPerDollar);
        expect(macro.assetPrices!.bondIndex).toBeCloseTo(100 * bitcoinPerDollar);
        expect(macro.assetPrices!.bitcoin).toBe(50_000);
    });
});

function minimalStateForTransition(overrides: Partial<GameState> = {}): GameState {
    const now = new Date('2035-01-01');
    const macro = {
        activeEvents: [],
        pendingCascades: [],
        occurredEventIds: ['btc_quantum_proof'],
        achievedMilestones: [],
        yearsElapsed: 12,
        monetaryStandard: 'fiat',
        globalGdp: 100_000_000_000_000,
        btcCirculatingSupply: 20_000_000,
        assetPrices: { stockIndex: 1000, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 400 },
        postBtcDriftRegime: undefined
    } as unknown as MacroState;

    return {
        config: { blackSwanMultiplier: 1, startDate: new Date('2030-01-01') } as GameState['config'],
        macro,
        companies: new Map(),
        events: [],
        eventLog: [],
        proposals: new Map(),
        alliances: [],
        techMilestones: [],
        currentDate: now,
        tickCount: 0,
        timeControl: {} as GameState['timeControl'],
        macroHistory: [],
        ...overrides
    } as unknown as GameState;
}

describe('triggerBitcoinStandardEvent post-BTC drift seeding', () => {
    const EPS = 1e-12;

    it('seeds deterministic delay and drift targets when rng is provided', () => {
        const state = minimalStateForTransition();
        const rngValues = [0.5, 0.2, 0.9, 0.4];
        let idx = 0;

        triggerBitcoinStandardEvent(state, { rng: () => rngValues[idx++] ?? 0.5 });

        const regime = state.macro.postBtcDriftRegime;
        expect(regime?.enabled).toBe(true);
        expect(regime?.startAfterYears).toBe(4);
        expect(regime?.rampYears).toBe(2);
        expect(regime?.transitionYear).toBe(12);
        expect(regime?.assetTargetAnnualDrift.stock_index).toBeCloseTo(0.007);
        expect(regime?.assetTargetAnnualDrift.real_estate).toBeCloseTo(0.0072);
        expect(regime?.assetTargetAnnualDrift.gold).toBeCloseTo(-0.003);
    });

    it('samples values within configured long-term band bounds', () => {
        const lowState = minimalStateForTransition();
        triggerBitcoinStandardEvent(lowState, { rng: () => 0 });
        const low = lowState.macro.postBtcDriftRegime;

        expect(low?.startAfterYears).toBeGreaterThanOrEqual(1);
        expect(low?.startAfterYears).toBeLessThanOrEqual(7);
        expect(low?.assetTargetAnnualDrift.stock_index).toBeGreaterThanOrEqual(-0.002);
        expect(low?.assetTargetAnnualDrift.stock_index).toBeLessThanOrEqual(0.019 + EPS);
        expect(low?.assetTargetAnnualDrift.real_estate).toBeGreaterThanOrEqual(-0.01);
        expect(low?.assetTargetAnnualDrift.real_estate).toBeLessThanOrEqual(0.008 + EPS);
        expect(low?.assetTargetAnnualDrift.gold).toBeGreaterThanOrEqual(-0.006);
        expect(low?.assetTargetAnnualDrift.gold).toBeLessThanOrEqual(0.001 + EPS);

        const highState = minimalStateForTransition();
        triggerBitcoinStandardEvent(highState, { rng: () => 1 });
        const high = highState.macro.postBtcDriftRegime;

        expect(high?.startAfterYears).toBeGreaterThanOrEqual(1);
        expect(high?.startAfterYears).toBeLessThanOrEqual(7);
        expect(high?.assetTargetAnnualDrift.stock_index).toBeGreaterThanOrEqual(-0.002);
        expect(high?.assetTargetAnnualDrift.stock_index).toBeLessThanOrEqual(0.019 + EPS);
        expect(high?.assetTargetAnnualDrift.real_estate).toBeGreaterThanOrEqual(-0.01);
        expect(high?.assetTargetAnnualDrift.real_estate).toBeLessThanOrEqual(0.008 + EPS);
        expect(high?.assetTargetAnnualDrift.gold).toBeGreaterThanOrEqual(-0.006);
        expect(high?.assetTargetAnnualDrift.gold).toBeLessThanOrEqual(0.001 + EPS);
    });
});

describe('triggerBitcoinStandardEvent company revenue floor conversion', () => {
    it('converts aiPresetAnnualRevenueFloor using the same divisor as trailingAnnualRevenue', () => {
        const state = minimalStateForTransition();
        const floorAnnualUsd = 1_000_000_000_000;
        const trailingAnnualUsd = 350_000_000_000;
        const company = makeCompany({
            id: 'megacap-ai',
            name: 'Megacap AI',
            dailyRevenue: trailingAnnualUsd / 365,
            trailingAnnualRevenue: trailingAnnualUsd,
            aiPresetAnnualRevenueFloor: floorAnnualUsd
        });
        state.companies = new Map([[company.id, company]]);

        triggerBitcoinStandardEvent(state, { rng: () => 0.5 });

        const converted = state.companies.get(company.id);
        expect(converted).toBeDefined();
        const after = converted!;

        expect(after.aiPresetAnnualRevenueFloor).toBeDefined();
        if (after.aiPresetAnnualRevenueFloor == null) {
            throw new Error('aiPresetAnnualRevenueFloor must remain defined after conversion');
        }

        const trailingRatio = trailingAnnualUsd / after.trailingAnnualRevenue;
        const floorRatio = floorAnnualUsd / after.aiPresetAnnualRevenueFloor;
        expect(floorRatio).toBeCloseTo(trailingRatio, 10);
        expect(after.aiPresetAnnualRevenueFloor).toBeLessThan(floorAnnualUsd);
    });
});
