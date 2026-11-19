import { describe, it, expect } from 'vitest';
import type { GameState, MacroState } from '#lib/game/types.js';
import { applyDebtPaydownAtBitcoinStandard } from '#lib/game/events/processor/bitcoinStandard.js';
import {
    BTC_AVAILABLE_SUPPLY,
    EXTERNAL_BTC_HOLDING_FRACTION,
    GOVERNMENT_BTC_RESERVE_FRACTION
} from '#lib/game/constants/bitcoinConstants.js';

function minimalState(overrides: { macro?: Partial<MacroState>; eventLog?: GameState['eventLog'] } = {}): GameState {
    const macro: MacroState = {
        activeEvents: [],
        pendingCascades: [],
        occurredEventIds: [],
        achievedMilestones: [],
        unemploymentRate: 0.05,
        assetPrices: { stockIndex: 100, bondIndex: 100, gold: 100, bitcoin: 100_000, realEstate: 100 },
        stockIndexEventFactors: {},
        debtToGdp: 1.5,
        globalGdp: 100_000_000_000_000,
        btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
        ...overrides.macro
    } as unknown as MacroState;
    return {
        config: { blackSwanMultiplier: 1, startDate: new Date('2030-01-01') } as GameState['config'],
        macro,
        companies: new Map(),
        events: [],
        eventLog: overrides.eventLog ?? [],
        proposals: new Map(),
        alliances: [],
        techMilestones: [],
        currentDate: new Date('2030-06-15'),
        tickCount: 0,
        timeControl: {} as GameState['timeControl'],
        macroHistory: []
    } as unknown as GameState;
}

describe('applyDebtPaydownAtBitcoinStandard', () => {
    it('reduces debtToGdp when reserve and price are sufficient', () => {
        const state = minimalState({ macro: { debtToGdp: 1.5, globalGdp: 100_000_000_000_000 } });
        const debtBefore = state.macro.debtToGdp;
        const price = 100_000;

        applyDebtPaydownAtBitcoinStandard(state, price);

        expect(state.macro.debtToGdp).toBeLessThan(debtBefore);
        expect(state.macro.debtToGdp).toBeGreaterThanOrEqual(0);
    });

    it('never sets debtToGdp below zero', () => {
        const state = minimalState({
            macro: { debtToGdp: 0.3, globalGdp: 100_000_000_000_000 }
        });
        const price = 10_000_000;

        applyDebtPaydownAtBitcoinStandard(state, price);

        expect(state.macro.debtToGdp).toBeGreaterThanOrEqual(0);
    });

    it('does nothing when effectiveBitcoinPrice is zero', () => {
        const state = minimalState({ macro: { debtToGdp: 1.2, globalGdp: 100_000_000_000_000 } });
        const debtBefore = state.macro.debtToGdp;

        applyDebtPaydownAtBitcoinStandard(state, 0);

        expect(state.macro.debtToGdp).toBe(debtBefore);
    });

    it('does nothing when globalGdp is zero', () => {
        const state = minimalState({ macro: { debtToGdp: 1.2, globalGdp: 0 } });
        const debtBefore = state.macro.debtToGdp;

        applyDebtPaydownAtBitcoinStandard(state, 100_000);

        expect(state.macro.debtToGdp).toBe(debtBefore);
    });

    it('appends paydown event to log when debt actually decreases', () => {
        const state = minimalState({
            macro: { debtToGdp: 1.5, globalGdp: 100_000_000_000_000 },
            eventLog: []
        });
        const price = 100_000;

        applyDebtPaydownAtBitcoinStandard(state, price);

        const paydownEntry = state.eventLog.find(
            e => e.type === 'world_event' && e.description?.includes('Governments used Bitcoin reserves')
        );
        expect(paydownEntry).toBeDefined();
        expect(paydownEntry?.description).toMatch(/debt-to-GDP fell from \d+% to \d+%/);
    });

    it('does not append to log when paydown yields no change (previous === next)', () => {
        const state = minimalState({
            macro: { debtToGdp: 0, globalGdp: 100_000_000_000_000 },
            eventLog: []
        });

        applyDebtPaydownAtBitcoinStandard(state, 100_000);

        expect(state.eventLog).toHaveLength(0);
    });

    it('paydown amount is capped by government reserve value', () => {
        const globalGdp = 100_000_000_000_000;
        const maxGameHoldings = BTC_AVAILABLE_SUPPLY * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const reserveBtc = maxGameHoldings * GOVERNMENT_BTC_RESERVE_FRACTION;
        const price = 50_000;
        const reserveValue = reserveBtc * price;
        const expectedPaydownRatio = reserveValue / globalGdp;

        const state = minimalState({
            macro: { debtToGdp: 2.0, globalGdp }
        });
        const debtBefore = state.macro.debtToGdp;

        applyDebtPaydownAtBitcoinStandard(state, price);

        const actualReduction = debtBefore - state.macro.debtToGdp;
        expect(actualReduction).toBeCloseTo(expectedPaydownRatio, 10);
    });

    it('paydown can reduce debt to zero when reserve value exceeds debt', () => {
        const globalGdp = 1_000_000_000;
        const state = minimalState({
            macro: { debtToGdp: 0.5, globalGdp }
        });
        const price = 1_000_000;

        applyDebtPaydownAtBitcoinStandard(state, price);

        expect(state.macro.debtToGdp).toBe(0);
    });
});
