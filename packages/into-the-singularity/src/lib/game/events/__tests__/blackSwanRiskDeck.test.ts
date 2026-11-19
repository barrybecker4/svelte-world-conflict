import { describe, it, expect } from 'vitest';
import {
    computeAdjustedDailyBlackSwanProbability,
    getBlackSwanRiskDeck,
    getAvailableEventsForCurrentState
} from '#lib/game/events/blackSwanRiskDeck.js';
import { BLACK_SWAN_EVENTS } from '#lib/game/events/eventCatalog.js';
import type { ActiveEvent, GameState, MacroState } from '#lib/game/types.js';

function minimalGameState(overrides: Partial<GameState> = {}): GameState {
    const now = new Date('2030-06-15');
    const macro = {
        activeEvents: [],
        pendingCascades: [],
        occurredEventIds: [] as string[],
        achievedMilestones: [] as string[],
        unemploymentRate: 0.05,
        inflationRate: 0.02,
        debtToGdp: 0.5,
        policyDecisions: new Map(),
        assetPrices: { stockIndex: 100, bondIndex: 100, gold: 100, bitcoin: 100, realEstate: 100 },
        stockIndexEventFactors: {},
        ...overrides.macro
    } as unknown as MacroState;
    return {
        config: {
            blackSwanMultiplier: 1,
            negativeOutcomeBias: 1,
            startDate: new Date('2030-01-01')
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
        startDate: new Date('2030-06-01'),
        endDate,
        severity: 3,
        appliedEffects: []
    };
}

describe('computeAdjustedDailyBlackSwanProbability', () => {
    it('reduces nation_btc_reserve daily probability under strict crypto regulation', () => {
        const event = BLACK_SWAN_EVENTS.find(e => e.id === 'nation_btc_reserve')!;
        const baseState = minimalGameState({
            macro: {
                ...minimalGameState().macro,
                policyDecisions: new Map([['strict_crypto_regulation', { outcome: 'no' }]])
            } as unknown as MacroState
        });
        const yesState = minimalGameState({
            macro: {
                ...minimalGameState().macro,
                policyDecisions: new Map([['strict_crypto_regulation', { outcome: 'yes' }]])
            } as unknown as MacroState
        });
        const dailyNo = computeAdjustedDailyBlackSwanProbability(event, baseState);
        const dailyYes = computeAdjustedDailyBlackSwanProbability(event, yesState);
        expect(dailyYes).toBeLessThan(dailyNo);
        expect(dailyYes / dailyNo).toBeCloseTo(0.45, 5);
    });

    it('reduces nation_btc_reserve further when debank_crypto is yes on top of strict regulation', () => {
        const event = BLACK_SWAN_EVENTS.find(e => e.id === 'nation_btc_reserve')!;
        const strictOnly = minimalGameState({
            macro: {
                ...minimalGameState().macro,
                policyDecisions: new Map([['strict_crypto_regulation', { outcome: 'yes' }]])
            } as unknown as MacroState
        });
        const strictAndDebank = minimalGameState({
            macro: {
                ...minimalGameState().macro,
                policyDecisions: new Map([
                    ['strict_crypto_regulation', { outcome: 'yes' }],
                    ['debank_crypto', { outcome: 'yes' }]
                ])
            } as unknown as MacroState
        });
        const dailyStrict = computeAdjustedDailyBlackSwanProbability(event, strictOnly);
        const dailyBoth = computeAdjustedDailyBlackSwanProbability(event, strictAndDebank);
        expect(dailyBoth).toBeLessThan(dailyStrict);
        expect(dailyBoth / dailyStrict).toBeCloseTo(0.52, 5);
    });

    it('reduces stablecoin_depeg daily probability under strict crypto regulation', () => {
        const event = BLACK_SWAN_EVENTS.find(e => e.id === 'stablecoin_depeg')!;
        const baseState = minimalGameState({
            macro: {
                ...minimalGameState().macro,
                policyDecisions: new Map([['strict_crypto_regulation', { outcome: 'no' }]])
            } as unknown as MacroState
        });
        const yesState = minimalGameState({
            macro: {
                ...minimalGameState().macro,
                policyDecisions: new Map([['strict_crypto_regulation', { outcome: 'yes' }]])
            } as unknown as MacroState
        });
        const dailyNo = computeAdjustedDailyBlackSwanProbability(event, baseState);
        const dailyYes = computeAdjustedDailyBlackSwanProbability(event, yesState);
        expect(dailyYes).toBeLessThan(dailyNo);
        expect(dailyYes / dailyNo).toBeCloseTo(0.7, 5);
    });

    it('matches policy multiplier effect on alien_contact', () => {
        const event = BLACK_SWAN_EVENTS.find(e => e.id === 'alien_contact')!;
        const baseState = minimalGameState({
            macro: {
                ...minimalGameState().macro,
                achievedMilestones: ['orbital_datacenters'],
                policyDecisions: new Map([['broadcast_presence', { outcome: 'no' }]])
            } as unknown as MacroState
        });
        const yesState = minimalGameState({
            macro: {
                ...minimalGameState().macro,
                achievedMilestones: ['orbital_datacenters'],
                policyDecisions: new Map([['broadcast_presence', { outcome: 'yes' }]])
            } as unknown as MacroState
        });
        const dailyNo = computeAdjustedDailyBlackSwanProbability(event, baseState);
        const dailyYes = computeAdjustedDailyBlackSwanProbability(event, yesState);
        expect(dailyYes).toBeGreaterThan(dailyNo);
        expect(dailyYes / dailyNo).toBeCloseTo(16, 5);
    });

    it('increases austerity daily probability when inflation rises (inflation multiplier)', () => {
        const event = BLACK_SWAN_EVENTS.find(e => e.id === 'austerity')!;
        const lowInflation = minimalGameState({
            macro: {
                ...minimalGameState().macro,
                inflationRate: 0.16,
                debtToGdp: 1.1
            } as unknown as MacroState
        });
        const highInflation = minimalGameState({
            macro: {
                ...minimalGameState().macro,
                inflationRate: 0.35,
                debtToGdp: 1.1
            } as unknown as MacroState
        });
        const dailyLow = computeAdjustedDailyBlackSwanProbability(event, lowInflation);
        const dailyHigh = computeAdjustedDailyBlackSwanProbability(event, highInflation);
        expect(dailyHigh).toBeGreaterThan(dailyLow);
    });

    it('raises major_war daily probability when political stability is low (context multiplier)', () => {
        const event = BLACK_SWAN_EVENTS.find(e => e.id === 'major_war')!;
        const stable = minimalGameState({
            macro: {
                ...minimalGameState().macro,
                politicalStability: 0.85
            } as unknown as MacroState
        });
        const fragile = minimalGameState({
            macro: {
                ...minimalGameState().macro,
                politicalStability: 0.25
            } as unknown as MacroState
        });
        const dailyStable = computeAdjustedDailyBlackSwanProbability(event, stable);
        const dailyFragile = computeAdjustedDailyBlackSwanProbability(event, fragile);
        expect(dailyFragile).toBeGreaterThan(dailyStable);
    });

    it('scales dystopia-catalog event daily probability by negativeOutcomeBias', () => {
        const event = BLACK_SWAN_EVENTS.find(e => e.id === 'china_leads_asi_race')!;
        const one = minimalGameState({
            config: {
                blackSwanMultiplier: 1,
                negativeOutcomeBias: 1,
                startDate: new Date('2030-01-01')
            } as GameState['config']
        });
        const two = minimalGameState({
            config: {
                blackSwanMultiplier: 1,
                negativeOutcomeBias: 2,
                startDate: new Date('2030-01-01')
            } as GameState['config']
        });
        const d1 = computeAdjustedDailyBlackSwanProbability(event, one);
        const d2 = computeAdjustedDailyBlackSwanProbability(event, two);
        expect(d2 / d1).toBeCloseTo(2, 5);
    });

    it('does not scale non-dystopia-catalog events by negativeOutcomeBias', () => {
        const event = BLACK_SWAN_EVENTS.find(e => e.id === 'major_war')!;
        const one = minimalGameState({
            config: {
                blackSwanMultiplier: 1,
                negativeOutcomeBias: 1,
                startDate: new Date('2030-01-01')
            } as GameState['config']
        });
        const strong = minimalGameState({
            config: {
                blackSwanMultiplier: 1,
                negativeOutcomeBias: 10,
                startDate: new Date('2030-01-01')
            } as GameState['config']
        });
        expect(computeAdjustedDailyBlackSwanProbability(event, one)).toBeCloseTo(
            computeAdjustedDailyBlackSwanProbability(event, strong),
            10
        );
    });
});

describe('getBlackSwanRiskDeck', () => {
    it('returns grace phase before grace period ends', () => {
        const state = minimalGameState({
            currentDate: new Date('2030-01-15'),
            config: {
                blackSwanMultiplier: 1,
                negativeOutcomeBias: 1,
                startDate: new Date('2030-01-01')
            } as GameState['config']
        });
        const deck = getBlackSwanRiskDeck(state, { limit: 8 });
        expect(deck.phase).toBe('grace');
        expect(deck.entries).toEqual([]);
        if (deck.phase === 'grace') {
            expect(deck.gracePeriodDays).toBe(30);
        }
    });

    it('returns active phase with ranked entries after grace period', () => {
        const state = minimalGameState({
            currentDate: new Date('2030-02-15'),
            config: {
                blackSwanMultiplier: 1,
                negativeOutcomeBias: 1,
                startDate: new Date('2030-01-01')
            } as GameState['config']
        });
        const deck = getBlackSwanRiskDeck(state, { limit: 8 });
        expect(deck.phase).toBe('active');
        expect(deck.entries.length).toBeGreaterThan(0);
        for (const e of deck.entries) {
            expect(e.dailyProbability).toBeGreaterThan(0);
            expect(e.contextMultiplier).toBeGreaterThan(0);
        }
        for (let i = 1; i < deck.entries.length; i++) {
            expect(deck.entries[i - 1]!.dailyProbability).toBeGreaterThanOrEqual(deck.entries[i]!.dailyProbability);
        }
    });

    it('excludes events that are already active', () => {
        const future = new Date('2031-01-01');
        const state = minimalGameState({
            currentDate: new Date('2030-06-15'),
            macro: {
                ...minimalGameState().macro,
                activeEvents: [activeEvent('flash_crash_stocks', future)]
            } as unknown as MacroState
        });
        const deck = getBlackSwanRiskDeck(state, { limit: 50 });
        expect(deck.phase).toBe('active');
        expect(deck.entries.some(e => e.id === 'flash_crash_stocks')).toBe(false);
    });

    it('omits events with zero daily probability', () => {
        const state = minimalGameState({
            currentDate: new Date('2030-06-15')
        });
        const available = getAvailableEventsForCurrentState(state);
        const zeroBaseAvailable = available.filter(e => e.baseProbability <= 0);
        const deck = getBlackSwanRiskDeck(state, { limit: 100 });
        expect(deck.phase).toBe('active');
        for (const z of zeroBaseAvailable) {
            expect(deck.entries.some(e => e.id === z.id)).toBe(false);
        }
    });

    it('respects limit', () => {
        const state = minimalGameState({
            currentDate: new Date('2030-06-15')
        });
        const deck = getBlackSwanRiskDeck(state, { limit: 3 });
        expect(deck.phase).toBe('active');
        expect(deck.entries.length).toBeLessThanOrEqual(3);
    });
});
