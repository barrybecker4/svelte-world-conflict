import { describe, it, expect } from 'vitest';
import {
    processBlackSwanEvents,
    cleanupExpiredEvents,
    triggerBitcoinStandardEvent,
    triggerBitcoinStandardApproachingEvent,
    triggerBitcoinTransitionClock
} from '$lib/game/events/EventProcessor';
import { checkPendingCascades } from '$lib/game/events/processor/cascades';
import { getAvailableEvents } from '$lib/game/events/eventCatalog';
import type { GameState, ActiveEvent, MacroState } from '$lib/game/types';
import { minimalCompany } from '../../ai/__tests__/aiTestHelpers';
import { createEmptyPortfolio } from '../../market/investments';
import { calculateValuation } from '../../company/formulas';
import type { RandomNumberGenerator } from 'multiplayer-framework/shared';

/** Yield `>= 1` so daily black swan rolls never fire new events when probability is fractional. */
const rngNoSwans: RandomNumberGenerator = { next: () => 1 } as RandomNumberGenerator;

/** All-zero draws for gradual transition float sampling (`next()` doubles as gradual `rng()`). */
const rngZeros: RandomNumberGenerator = { next: () => 0 } as RandomNumberGenerator;

function rngSeq(...vals: number[]): RandomNumberGenerator {
    let i = 0;
    return { next: () => vals[i++] ?? 1 } as RandomNumberGenerator;
}

function minimalGameState(overrides: Partial<GameState> = {}): GameState {
    const now = new Date('2030-06-15');
    const macro = {
        activeEvents: [],
        pendingCascades: [],
        occurredEventIds: [] as string[],
        achievedMilestones: [],
        unemploymentRate: 0.05,
        inflationRate: 0.02,
        debtToGdp: 0.5,
        assetPrices: { stockIndex: 100, bondIndex: 100, gold: 100, bitcoin: 100, realEstate: 100 },
        stockIndexEventFactors: {},
        regulatoryEnvironment: {
            ai_ml: 0.5,
            robotics: 0.5,
            biotech: 0.5,
            energy: 0.5,
            finance: 0.5,
            semiconductors: 0.5,
            consumer_tech: 0.5,
            defense: 0.5
        },
        policyDecisions: new Map(),
        ...overrides
    } as unknown as MacroState;
    return {
        config: {
            blackSwanMultiplier: 1,
            startDate: new Date('2030-01-01'),
            negativeOutcomeBias: 1
        } as GameState['config'],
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

function activeEvent(id: string, endDate: Date | null): ActiveEvent {
    return {
        id,
        name: id,
        description: '',
        startDate: new Date('2030-01-01'),
        endDate,
        severity: 3,
        appliedEffects: []
    };
}

describe('cleanupExpiredEvents', () => {
    it('removes expired events and keeps still-active events', () => {
        const now = new Date('2030-06-15');
        const past = new Date('2030-01-01');
        const future = new Date('2031-01-01');
        const state = minimalGameState({
            currentDate: now,
            macro: {
                ...minimalGameState().macro,
                activeEvents: [activeEvent('expired_event', past), activeEvent('still_active', future)],
                stockIndexEventFactors: { expired_event: 0.8, still_active: 0.9 }
            } as unknown as MacroState
        });

        cleanupExpiredEvents(state);

        expect(state.macro.activeEvents.map(e => e.id)).toEqual(['still_active']);
    });

    it('keeps instant events on the day they trigger so clients can show popups', () => {
        const now = new Date('2030-06-15');
        const state = minimalGameState({
            currentDate: now,
            macro: {
                ...minimalGameState().macro,
                activeEvents: [
                    {
                        ...activeEvent('instant_event', null),
                        startDate: now
                    },
                    activeEvent('duration_event', new Date('2031-01-01'))
                ],
                stockIndexEventFactors: { instant_event: 0.5, duration_event: 0.9 }
            } as unknown as MacroState
        });

        cleanupExpiredEvents(state);

        expect(state.macro.activeEvents.map(e => e.id)).toEqual(['instant_event', 'duration_event']);
    });

    it('removes instant events after their trigger day has passed', () => {
        const state = minimalGameState({
            currentDate: new Date('2030-06-16'),
            macro: {
                ...minimalGameState().macro,
                activeEvents: [
                    {
                        ...activeEvent('instant_event', null),
                        startDate: new Date('2030-06-15')
                    },
                    activeEvent('duration_event', new Date('2031-01-01'))
                ],
                stockIndexEventFactors: { instant_event: 0.5, duration_event: 0.9 }
            } as unknown as MacroState
        });

        cleanupExpiredEvents(state);

        expect(state.macro.activeEvents.map(e => e.id)).toEqual(['duration_event']);
        expect(state.macro.stockIndexEventFactors).toEqual({ duration_event: 0.9 });
    });

    it('removes expired event ids from stockIndexEventFactors', () => {
        const now = new Date('2030-06-15');
        const past = new Date('2030-01-01');
        const state = minimalGameState({
            currentDate: now,
            macro: {
                ...minimalGameState().macro,
                activeEvents: [activeEvent('expired_event', past), activeEvent('still_active', new Date('2031-01-01'))],
                stockIndexEventFactors: { expired_event: 0.7, still_active: 0.85 }
            } as unknown as MacroState
        });

        cleanupExpiredEvents(state);

        expect(state.macro.stockIndexEventFactors).toEqual({ still_active: 0.85 });
    });

    it('removes expired event ids from techProgressEventFactors', () => {
        const now = new Date('2030-06-15');
        const past = new Date('2030-01-01');
        const state = minimalGameState({
            currentDate: now,
            macro: {
                ...minimalGameState().macro,
                activeEvents: [activeEvent('expired_event', past), activeEvent('still_active', new Date('2031-01-01'))],
                techProgressEventFactors: { expired_event: 0.4, still_active: 0.5 }
            } as unknown as MacroState
        });

        cleanupExpiredEvents(state);

        expect(state.macro.techProgressEventFactors).toEqual({ still_active: 0.5 });
    });

    it('does not touch stockIndexEventFactors when no events removed', () => {
        const now = new Date('2030-06-15');
        const state = minimalGameState({
            currentDate: now,
            macro: {
                ...minimalGameState().macro,
                activeEvents: [activeEvent('future_event', new Date('2031-01-01'))],
                stockIndexEventFactors: { future_event: 0.9 }
            } as unknown as MacroState
        });

        cleanupExpiredEvents(state);

        expect(state.macro.stockIndexEventFactors).toEqual({ future_event: 0.9 });
    });
});

describe('processBlackSwanEvents', () => {
    it('runs cleanup so expired events are removed after run', () => {
        const now = new Date('2030-06-15');
        const past = new Date('2030-01-01');
        const state = minimalGameState({
            currentDate: now,
            macro: {
                ...minimalGameState().macro,
                activeEvents: [activeEvent('expired_event', past), activeEvent('still_active', new Date('2031-01-01'))],
                stockIndexEventFactors: { expired_event: 0.8, still_active: 0.9 }
            } as unknown as MacroState
        });

        processBlackSwanEvents(state, rngNoSwans);

        expect(state.macro.activeEvents.map(e => e.id)).toEqual(['still_active']);
        expect(state.macro.stockIndexEventFactors).toEqual({ still_active: 0.9 });
    });

    it('does not roll new events during grace period (first month after start)', () => {
        const startDate = new Date('2030-01-01');
        const withinGrace = new Date('2030-01-15');
        const state = minimalGameState({
            config: { blackSwanMultiplier: 1, startDate } as GameState['config'],
            currentDate: withinGrace
        });
        const result = processBlackSwanEvents(state, rngNoSwans);
        expect(result).toHaveLength(0);
        expect(state.macro.activeEvents).toHaveLength(0);
    });

    it('does not roll a non-repeatable event again after it has occurred and left activeEvents', () => {
        const startDate = new Date('2030-01-01');
        const afterGrace = new Date('2030-02-15');
        const state = minimalGameState({
            config: { blackSwanMultiplier: 1, startDate } as GameState['config'],
            currentDate: afterGrace,
            macro: {
                ...minimalGameState().macro,
                occurredEventIds: ['flash_crash_stocks'],
                activeEvents: []
            } as unknown as MacroState
        });
        const pool = getAvailableEvents({
            achievedMilestones: state.macro.achievedMilestones,
            unemploymentRate: state.macro.unemploymentRate,
            inflationRate: state.macro.inflationRate,
            debtToGdp: state.macro.debtToGdp,
            occurredEventIds: state.macro.occurredEventIds ?? [],
            policyDecisions: state.macro.policyDecisions
        });
        expect(pool.find(e => e.id === 'flash_crash_stocks')).toBeUndefined();
        const triggered = processBlackSwanEvents(state, rngNoSwans);
        expect(triggered.every(e => e.id !== 'flash_crash_stocks')).toBe(true);
        expect((state.macro.occurredEventIds ?? []).filter(id => id === 'flash_crash_stocks')).toHaveLength(1);
    });

    it('does not fire pending cascades during grace period', () => {
        const startDate = new Date('2030-01-01');
        const withinGrace = new Date('2030-01-15');
        const state = minimalGameState({
            config: { blackSwanMultiplier: 1, startDate } as GameState['config'],
            currentDate: withinGrace,
            macro: {
                ...minimalGameState().macro,
                pendingCascades: [{ eventId: 'inflation_spike', triggerDate: withinGrace }]
            } as unknown as MacroState
        });
        const result = processBlackSwanEvents(state, rngNoSwans);
        expect(result).toHaveLength(0);
        expect(state.macro.activeEvents).toHaveLength(0);
        expect(state.macro.pendingCascades).toHaveLength(1);
    });

    it('does not fire pending cascade when target has blockedByEvents and blocker is in occurredEventIds', () => {
        const startDate = new Date('2030-01-01');
        const afterGrace = new Date('2030-02-15');
        const state = minimalGameState({
            config: {
                blackSwanMultiplier: 1,
                startDate,
                negativeOutcomeBias: 1
            } as GameState['config'],
            currentDate: afterGrace,
            macro: {
                ...minimalGameState().macro,
                occurredEventIds: ['bitcoin_standard'],
                pendingCascades: [{ eventId: 'inflation_spike', triggerDate: afterGrace }]
            } as unknown as MacroState
        });
        processBlackSwanEvents(state, rngNoSwans);
        expect(state.macro.activeEvents).toHaveLength(0);
        expect(state.macro.pendingCascades).toHaveLength(0);
    });

    it('clears recurring asset buys and logs cancellation when Bitcoin standard triggers', () => {
        const company = minimalCompany({
            id: 'c1',
            recurringAssetBuys: [{ asset: 'gold', amount: 10_000 }]
        });
        const state = minimalGameState({
            companies: new Map([['c1', company]]),
            macro: {
                ...minimalGameState().macro,
                monetaryStandard: 'fiat',
                occurredEventIds: [],
                assetPrices: {
                    stockIndex: 100,
                    bondIndex: 100,
                    gold: 2000,
                    bitcoin: 50_000,
                    realEstate: 100
                }
            } as unknown as MacroState
        });
        triggerBitcoinStandardEvent(state);
        expect(company.recurringAssetBuys).toBeUndefined();
        const cancelled = state.eventLog.filter(e => e.type === 'recurring_buys_cancelled_bitcoin_standard');
        expect(cancelled).toHaveLength(1);
        expect(cancelled[0].companyId).toBe('c1');
        expect(cancelled[0].description).toContain('Bitcoin standard');
    });

    it('pushes event id to occurredEventIds when event is triggered', () => {
        const startDate = new Date('2030-01-01');
        const afterGrace = new Date('2030-02-15');
        const state = minimalGameState({
            config: { blackSwanMultiplier: 1, startDate } as GameState['config'],
            currentDate: afterGrace,
            macro: {
                ...minimalGameState().macro,
                occurredEventIds: []
            } as unknown as MacroState
        });
        triggerBitcoinStandardEvent(state);
        expect(state.macro.occurredEventIds).toContain('bitcoin_standard');
        expect(state.macro.activeEvents.some(e => e.id === 'bitcoin_standard')).toBe(true);
    });

    it('throws when bitcoin standard transition is attempted without a valid bitcoin price', () => {
        const state = minimalGameState({
            macro: {
                ...minimalGameState().macro,
                assetPrices: {
                    stockIndex: 100,
                    bondIndex: 100,
                    gold: 2000,
                    bitcoin: 0,
                    realEstate: 300_000
                }
            } as unknown as MacroState
        });

        expect(() => triggerBitcoinStandardEvent(state)).toThrow(
            'Bitcoin standard transition requires a valid assetPrices.bitcoin'
        );
    });

    it('converts bond holdings to Bitcoin at market price when bitcoin standard is triggered', () => {
        const bondPrice = 100;
        const btcPrice = 50_000;
        const bondQty = 10_000;
        const initialCash = 1_000_000;
        const portfolio = createEmptyPortfolio();
        portfolio.bond_index = bondQty;
        const company = minimalCompany({
            id: 'c1',
            cash: initialCash,
            portfolio
        });
        const state = minimalGameState({
            macro: {
                ...minimalGameState().macro,
                monetaryStandard: 'bitcoin',
                occurredEventIds: [],
                assetPrices: {
                    stockIndex: 100,
                    bondIndex: bondPrice,
                    gold: 2000,
                    bitcoin: btcPrice,
                    realEstate: 300_000
                }
            } as unknown as MacroState,
            companies: new Map([['c1', company]])
        });

        triggerBitcoinStandardEvent(state);

        const c = state.companies.get('c1')!;
        expect(c.portfolio.bond_index).toBe(0);
        const expectedBtc = (bondQty * bondPrice) / btcPrice;
        expect(c.portfolio.bitcoin).toBe(0);
        expect(c.cash).toBe(initialCash / btcPrice + expectedBtc);
    });

    it('caps bond conversion at allocable supply and revalues BTC when conversion would exceed supply', () => {
        const bondPrice = 100;
        const btcPrice = 50_000;
        const supply = 1_000;
        const maxGameHoldings = supply * 0.1;
        const portfolioA = createEmptyPortfolio();
        portfolioA.bond_index = 1_000_000;
        const portfolioB = createEmptyPortfolio();
        portfolioB.bond_index = 500_000;
        const companyA = minimalCompany({ id: 'a', portfolio: portfolioA });
        const companyB = minimalCompany({ id: 'b', portfolio: portfolioB });
        const state = minimalGameState({
            macro: {
                ...minimalGameState().macro,
                monetaryStandard: 'bitcoin',
                occurredEventIds: [],
                btcCirculatingSupply: supply,
                assetPrices: {
                    stockIndex: 100,
                    bondIndex: bondPrice,
                    gold: 2000,
                    bitcoin: btcPrice,
                    realEstate: 300_000
                }
            } as unknown as MacroState,
            companies: new Map([
                ['a', companyA],
                ['b', companyB]
            ])
        });

        triggerBitcoinStandardEvent(state);

        const totalBondDollars = 1_000_000 * bondPrice + 500_000 * bondPrice;
        const effectiveBtcPrice = totalBondDollars / maxGameHoldings;
        expect(companyA.portfolio.bond_index).toBe(0);
        expect(companyB.portfolio.bond_index).toBe(0);
        expect(companyA.portfolio.bitcoin).toBe(0);
        expect(companyB.portfolio.bitcoin).toBe(0);
        expect(state.macro.assetPrices.bitcoin).toBeCloseTo(effectiveBtcPrice, 5);
        const btcShareA = (maxGameHoldings * (1_000_000 * bondPrice)) / totalBondDollars;
        const btcShareB = (maxGameHoldings * (500_000 * bondPrice)) / totalBondDollars;
        expect(companyA.cash).toBeCloseTo(1_000_000 / effectiveBtcPrice + btcShareA, 0);
        expect(companyB.cash).toBeCloseTo(1_000_000 / effectiveBtcPrice + btcShareB, 0);
        const btcPerDollarSpot = 1 / btcPrice;
        expect(state.macro.btcPerDollarAtTransition).toBeCloseTo(btcPerDollarSpot, 5);
        expect(state.macro.assetPrices.stockIndex).toBeCloseTo(100 * btcPerDollarSpot, 5);
        expect(state.macro.assetPrices.gold).toBeCloseTo(2000 * btcPerDollarSpot, 5);
        expect(state.macro.assetPrices.realEstate).toBeCloseTo(300_000 * btcPerDollarSpot, 5);
    });

    it('keeps Strategy-like BTC treasury by merging it into cash at transition', () => {
        const btcPrice = 50_000;
        const strategyPortfolio = createEmptyPortfolio();
        strategyPortfolio.bitcoin = 843_330;
        const strategy = minimalCompany({
            id: 'strategy',
            name: 'Strategy',
            cash: 9_000_000_000,
            portfolio: strategyPortfolio
        });
        const state = minimalGameState({
            macro: {
                ...minimalGameState().macro,
                monetaryStandard: 'fiat',
                occurredEventIds: [],
                assetPrices: {
                    stockIndex: 100,
                    bondIndex: 100,
                    gold: 2000,
                    bitcoin: btcPrice,
                    realEstate: 300_000
                }
            } as unknown as MacroState,
            companies: new Map([['strategy', strategy]])
        });

        triggerBitcoinStandardEvent(state);

        const c = state.companies.get('strategy')!;
        expect(c.portfolio.bitcoin).toBe(0);
        expect(c.cash).toBeCloseTo(843_330 + 9_000_000_000 / btcPrice, 8);
        expect(c.cash).toBeGreaterThan(800_000);
    });

    it('triggerBitcoinTransitionClock on gradual path queues milestones and final bitcoin_standard five to ten years out', () => {
        const currentDate = new Date('2030-06-15');
        const state = minimalGameState({
            currentDate,
            macro: {
                ...minimalGameState().macro,
                monetaryStandard: 'transitional',
                bitcoinAdoption: 76,
                fiatConfidence: 70,
                inflationRate: 0.12,
                occurredEventIds: [],
                pendingCascades: []
            } as unknown as MacroState
        });
        const inflationBefore = state.macro.inflationRate;

        triggerBitcoinTransitionClock(state, rngZeros);

        expect(state.macro.btcTransitionPath).toBe('gradual');
        expect(state.macro.occurredEventIds).toContain('btc_transition_strategic_commitment');
        expect(state.macro.inflationRate).toBeLessThan(inflationBefore);
        const bs = state.macro.pendingCascades.find(c => c.eventId === 'bitcoin_standard');
        expect(bs).toBeDefined();
        const spanMs = bs!.triggerDate.getTime() - currentDate.getTime();
        const spanYears = spanMs / (365.25 * 24 * 60 * 60 * 1000);
        expect(spanYears).toBeGreaterThanOrEqual(4.9);
        expect(spanYears).toBeLessThanOrEqual(10.1);
        expect(state.macro.plannedBitcoinStandardDate?.getTime()).toBe(bs!.triggerDate.getTime());
    });

    it('triggerBitcoinTransitionClock on gradual path can start hybrid anchor without scheduling bitcoin_standard', () => {
        const currentDate = new Date('2030-06-15');
        const state = minimalGameState({
            currentDate,
            macro: {
                ...minimalGameState().macro,
                monetaryStandard: 'transitional',
                bitcoinAdoption: 76,
                fiatConfidence: 70,
                occurredEventIds: [],
                pendingCascades: [],
                policyOutcomeLedger: new Map<string, 'yes' | 'no'>([
                    ['btc_public_obligations_btc', 'no'],
                    ['btc_public_sector_holdings', 'no'],
                    ['btc_self_custody_tax_regime', 'yes'],
                    ['strict_crypto_regulation', 'yes']
                ])
            } as unknown as MacroState
        });

        const rngHybrid: RandomNumberGenerator = { next: () => 1 } as RandomNumberGenerator;
        triggerBitcoinTransitionClock(state, rngHybrid);

        expect(state.macro.btcTransitionPath).toBe('gradual');
        expect(state.macro.btcGradualRegime).toBe('hybrid_permanent');
        expect(state.macro.occurredEventIds).toContain('btc_transition_hybrid_dual_anchor');
        expect(state.macro.pendingCascades.some(c => c.eventId === 'bitcoin_standard')).toBe(false);
        expect(state.macro.plannedBitcoinStandardDate).toBeUndefined();
    });

    it('queueRecoveryBitcoinStandardCascade does not enqueue bitcoin_standard under hybrid_permanent', () => {
        const currentDate = new Date('2030-06-15');
        const state = minimalGameState({
            currentDate,
            macro: {
                ...minimalGameState().macro,
                monetaryStandard: 'transitional',
                bitcoinAdoption: 76,
                fiatConfidence: 70,
                btcGradualRegime: 'hybrid_permanent',
                occurredEventIds: ['btc_transition_hybrid_dual_anchor', 'btc_quantum_proof'],
                pendingCascades: []
            } as unknown as MacroState
        });

        checkPendingCascades(state, rngNoSwans);
        expect(state.macro.pendingCascades.some(c => c.eventId === 'bitcoin_standard')).toBe(false);
    });

    it('triggerBitcoinStandardApproachingEvent pushes event and queues bitcoin_standard cascade twelve months later', () => {
        const startDate = new Date('2030-01-01');
        const currentDate = new Date('2030-06-15');
        const state = minimalGameState({
            config: { blackSwanMultiplier: 1, startDate } as GameState['config'],
            currentDate,
            macro: {
                ...minimalGameState().macro,
                monetaryStandard: 'transitional',
                occurredEventIds: [],
                pendingCascades: []
            } as unknown as MacroState
        });

        triggerBitcoinStandardApproachingEvent(state, rngSeq(0.01, 0.99));

        expect(state.macro.occurredEventIds).toContain('bitcoin_standard_approaching');
        expect(state.macro.activeEvents.some(e => e.id === 'bitcoin_standard_approaching')).toBe(true);
        expect(state.macro.pendingCascades.length).toBeGreaterThanOrEqual(1);
        const bitcoinStandardCascade = state.macro.pendingCascades.find(c => c.eventId === 'bitcoin_standard');
        expect(bitcoinStandardCascade).toBeDefined();
        const twelveMonthsLater = new Date(currentDate);
        twelveMonthsLater.setMonth(twelveMonthsLater.getMonth() + 12);
        expect(bitcoinStandardCascade!.triggerDate.getFullYear()).toBe(twelveMonthsLater.getFullYear());
        expect(bitcoinStandardCascade!.triggerDate.getMonth()).toBe(twelveMonthsLater.getMonth());
        const logEntry = state.eventLog.find(
            e =>
                e.type === 'world_event' && (e.data as { eventId?: string })?.eventId === 'bitcoin_standard_approaching'
        );
        expect(logEntry).toBeDefined();
        expect(logEntry?.description).not.toContain('{TRANSITION_DATE}');
        expect(logEntry?.description).toMatch(/\bJune\b.*2031/);
    });

    it('when bitcoin_standard cascade fires, conversion uses penalty multiplier (2x price = half BTC)', () => {
        const startDate = new Date('2030-01-01');
        const currentDate = new Date('2030-02-15');
        const btcPrice = 50_000;
        const cashDollars = 1_000_000;
        const state = minimalGameState({
            config: { blackSwanMultiplier: 1, startDate } as GameState['config'],
            currentDate,
            macro: {
                ...minimalGameState().macro,
                monetaryStandard: 'transitional',
                btcTransitionPath: 'crisis',
                occurredEventIds: ['btc_quantum_proof'],
                pendingCascades: [{ eventId: 'bitcoin_standard', triggerDate: currentDate }],
                assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: btcPrice, realEstate: 300_000 }
            } as unknown as MacroState,
            companies: new Map([
                ['c1', minimalCompany({ id: 'c1', cash: cashDollars, portfolio: createEmptyPortfolio() })]
            ])
        });

        processBlackSwanEvents(state, rngNoSwans);

        expect(state.macro.monetaryStandard).toBe('bitcoin');
        expect(state.macro.occurredEventIds).toContain('bitcoin_standard');
        const c = state.companies.get('c1')!;
        const atMarketBtc = cashDollars / btcPrice;
        const atPenaltyBtc = cashDollars / (btcPrice * 2);
        expect(c.cash).toBe(atPenaltyBtc);
        expect(c.cash).toBeLessThan(atMarketBtc);
    });

    it('when bitcoin_standard cascade fires on gradual path, conversion uses market multiplier (no penalty)', () => {
        const startDate = new Date('2030-01-01');
        const currentDate = new Date('2030-02-15');
        const btcPrice = 50_000;
        const cashDollars = 1_000_000;
        const state = minimalGameState({
            config: { blackSwanMultiplier: 1, startDate } as GameState['config'],
            currentDate,
            macro: {
                ...minimalGameState().macro,
                monetaryStandard: 'transitional',
                btcTransitionPath: 'gradual',
                occurredEventIds: ['btc_quantum_proof'],
                pendingCascades: [{ eventId: 'bitcoin_standard', triggerDate: currentDate }],
                assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: btcPrice, realEstate: 300_000 }
            } as unknown as MacroState,
            companies: new Map([
                ['c1', minimalCompany({ id: 'c1', cash: cashDollars, portfolio: createEmptyPortfolio() })]
            ])
        });

        processBlackSwanEvents(state, rngNoSwans);

        expect(state.macro.monetaryStandard).toBe('bitcoin');
        const c = state.companies.get('c1')!;
        const atMarketBtc = cashDollars / btcPrice;
        expect(c.cash).toBeCloseTo(atMarketBtc, 8);
    });

    it('reduces debtToGdp at transition using government BTC reserve (one-time paydown)', () => {
        const btcPrice = 50_000;
        const state = minimalGameState({
            macro: {
                ...minimalGameState().macro,
                monetaryStandard: 'bitcoin',
                occurredEventIds: [],
                debtToGdp: 1.2,
                globalGdp: 100_000_000_000_000,
                assetPrices: {
                    stockIndex: 100,
                    bondIndex: 100,
                    gold: 2000,
                    bitcoin: btcPrice,
                    realEstate: 300_000
                }
            } as unknown as MacroState,
            companies: new Map()
        });
        const debtBefore = state.macro.debtToGdp;

        triggerBitcoinStandardEvent(state);

        expect(state.macro.debtToGdp).toBeLessThan(debtBefore);
        expect(state.macro.debtToGdp).toBeGreaterThanOrEqual(0);
    });

    it('sets sharePriceAtBtcTransition to post-transition equilibrium (Bitcoin formula) for active companies', () => {
        const btcPrice = 50_000;
        const company = minimalCompany({
            id: 'c1',
            cash: 1_000_000,
            valuation: 20_000_000,
            trailingAnnualRevenue: 5_000_000,
            sharesOutstanding: 10_000_000,
            sharePrice: 2,
            portfolio: createEmptyPortfolio()
        });
        const state = minimalGameState({
            macro: {
                ...minimalGameState().macro,
                monetaryStandard: 'fiat',
                occurredEventIds: [],
                gdpGrowthRate: 0.02,
                globalGdp: 100_000_000_000_000,
                marketSentiment: 0.5,
                cumulativeInflation: 0,
                bitcoinAdoption: 100,
                yearsElapsed: 1,
                laborForce: 160_000_000,
                globalAIPopulation: { total: 0, byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 } },
                aiProductivityGain: 0,
                techProgressMultiplier: {},
                assetPrices: {
                    stockIndex: 100,
                    bondIndex: 100,
                    gold: 2000,
                    bitcoin: btcPrice,
                    realEstate: 300_000
                }
            } as unknown as MacroState,
            companies: new Map([['c1', company]])
        });

        triggerBitcoinStandardEvent(state);

        const macro = state.macro;
        expect(macro.monetaryStandard).toBe('bitcoin');
        expect(macro.globalGdpBtc).toBeDefined();
        expect(macro.globalGdpBtc).toBeGreaterThan(0);
        const c = state.companies.get('c1')!;
        expect(c.sharePriceAtBtcTransition).toBeDefined();
        const expectedValuation = calculateValuation(c, macro);
        if (expectedValuation > 0 && (c.sharesOutstanding ?? 0) > 0) {
            const expectedBaseline = expectedValuation / (c.sharesOutstanding ?? 1);
            expect(c.sharePriceAtBtcTransition).toBeCloseTo(expectedBaseline, 10);
        }
    });

    it('values player-company stakes after every company share price is rebased to BTC', () => {
        const btcPrice = 50_000;
        const holderPortfolio = createEmptyPortfolio();
        holderPortfolio.player_companies.set('target-founder', 1_000);
        const holder = minimalCompany({
            id: 'holder',
            founderId: 'holder-founder',
            cash: 1_000_000,
            valuation: 20_000_000,
            trailingAnnualRevenue: 5_000_000,
            sharesOutstanding: 10_000_000,
            sharePrice: 2,
            portfolio: holderPortfolio
        });
        const target = minimalCompany({
            id: 'target',
            founderId: 'target-founder',
            cash: 1_000_000,
            valuation: 10_000_000_000_000,
            trailingAnnualRevenue: 5_000_000,
            sharesOutstanding: 1_000_000,
            sharePrice: 10_000_000,
            portfolio: createEmptyPortfolio()
        });
        const state = minimalGameState({
            macro: {
                ...minimalGameState().macro,
                monetaryStandard: 'fiat',
                occurredEventIds: [],
                gdpGrowthRate: 0.02,
                globalGdp: 100_000_000_000_000,
                marketSentiment: 0.5,
                cumulativeInflation: 0,
                bitcoinAdoption: 100,
                yearsElapsed: 1,
                laborForce: 160_000_000,
                globalAIPopulation: { total: 0, byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 } },
                aiProductivityGain: 0,
                techProgressMultiplier: {},
                assetPrices: {
                    stockIndex: 100,
                    bondIndex: 100,
                    gold: 2000,
                    bitcoin: btcPrice,
                    realEstate: 300_000
                }
            } as unknown as MacroState,
            companies: new Map([
                ['holder', holder],
                ['target', target]
            ])
        });

        triggerBitcoinStandardEvent(state);

        expect(target.sharePrice).toBeLessThan(1);
        expect(holder.netWorth).toBeLessThan(1_000_000);
    });

    it('does not fire bitcoin_standard cascade when btc_quantum_proof has not occurred', () => {
        const currentDate = new Date('2030-02-15');
        const state = minimalGameState({
            config: { blackSwanMultiplier: 1, startDate: new Date('2030-01-01') } as GameState['config'],
            currentDate,
            macro: {
                ...minimalGameState().macro,
                monetaryStandard: 'transitional',
                occurredEventIds: [],
                pendingCascades: [{ eventId: 'bitcoin_standard', triggerDate: currentDate }],
                assetPrices: {
                    stockIndex: 100,
                    bondIndex: 100,
                    gold: 2000,
                    bitcoin: 50_000,
                    realEstate: 300_000
                }
            } as unknown as MacroState
        });

        processBlackSwanEvents(state, rngNoSwans);

        expect(state.macro.monetaryStandard).toBe('transitional');
        expect(state.macro.occurredEventIds).not.toContain('bitcoin_standard');
    });

    it('fires bitcoin_standard via recovery when btc_quantum_proof occurred after original cascade was skipped', () => {
        const currentDate = new Date('2030-12-01');
        const state = minimalGameState({
            config: { blackSwanMultiplier: 1, startDate: new Date('2030-01-01') } as GameState['config'],
            currentDate,
            macro: {
                ...minimalGameState().macro,
                monetaryStandard: 'transitional',
                occurredEventIds: ['bitcoin_standard_approaching', 'btc_quantum_proof'],
                pendingCascades: [],
                assetPrices: {
                    stockIndex: 100,
                    bondIndex: 100,
                    gold: 2000,
                    bitcoin: 50_000,
                    realEstate: 300_000
                }
            } as unknown as MacroState
        });

        processBlackSwanEvents(state, rngNoSwans);

        expect(state.macro.monetaryStandard).toBe('bitcoin');
        expect(state.macro.occurredEventIds).toContain('bitcoin_standard');
    });

    it('fires bitcoin_standard via recovery when gradual clock started and quantum proof arrives late', () => {
        const currentDate = new Date('2030-12-01');
        const state = minimalGameState({
            config: { blackSwanMultiplier: 1, startDate: new Date('2030-01-01') } as GameState['config'],
            currentDate,
            macro: {
                ...minimalGameState().macro,
                monetaryStandard: 'transitional',
                occurredEventIds: ['btc_transition_strategic_commitment', 'btc_quantum_proof'],
                pendingCascades: [],
                assetPrices: {
                    stockIndex: 100,
                    bondIndex: 100,
                    gold: 2000,
                    bitcoin: 50_000,
                    realEstate: 300_000
                }
            } as unknown as MacroState
        });

        processBlackSwanEvents(state, rngNoSwans);

        expect(state.macro.monetaryStandard).toBe('bitcoin');
        expect(state.macro.occurredEventIds).toContain('bitcoin_standard');
    });

    it('does not fire non-repeatable event from cascade when already in occurredEventIds', () => {
        const currentDate = new Date('2030-02-15');
        const state = minimalGameState({
            config: { blackSwanMultiplier: 1, startDate: new Date('2030-01-01') } as GameState['config'],
            currentDate,
            macro: {
                ...minimalGameState().macro,
                occurredEventIds: ['btc_quantum_proof'],
                bitcoinAdoption: 25,
                pendingCascades: [{ eventId: 'btc_quantum_proof', triggerDate: currentDate }]
            } as unknown as MacroState
        });

        checkPendingCascades(state, rngNoSwans);

        const occurredEventIds = state.macro.occurredEventIds ?? [];
        expect(occurredEventIds.filter(id => id === 'btc_quantum_proof').length).toBe(1);
        expect(state.macro.bitcoinAdoption).toBe(25);
    });

    it('when nuclear_war_extinction fires via cascade, sets extinctionReached', () => {
        const currentDate = new Date('2030-08-01');
        const state = minimalGameState({
            config: { blackSwanMultiplier: 1, startDate: new Date('2030-01-01') } as GameState['config'],
            currentDate,
            tickCount: 400,
            macro: {
                ...minimalGameState().macro,
                occurredEventIds: [],
                pendingCascades: [{ eventId: 'nuclear_war_extinction', triggerDate: currentDate }],
                globalPopulation: 8_000_000_000,
                laborForce: 4_000_000_000,
                debtToGdp: 1,
                inflationRate: 0.02,
                assetPrices: {
                    stockIndex: 100,
                    bondIndex: 100,
                    gold: 2000,
                    bitcoin: 50000,
                    realEstate: 100
                }
            } as unknown as MacroState
        });

        checkPendingCascades(state, rngNoSwans);

        expect(state.macro.extinctionReached).toBe(true);
        expect(state.macro.occurredEventIds).toContain('nuclear_war_extinction');
        expect(state.macro.globalPopulation).toBe(0);
    });
});
