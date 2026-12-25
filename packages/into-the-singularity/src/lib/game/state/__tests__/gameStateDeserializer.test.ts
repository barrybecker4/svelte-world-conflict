import { describe, it, expect } from 'vitest';
import { deserializeGameState } from '../gameStateDeserializer';
import { minimalGameState, minimalCompany, minimalMacro } from '../../ai/__tests__/aiTestHelpers';
import { TimeControlImpl } from '../../time/TimeControl';
import { serializeGameState } from '../gameStateSerializer';
import { BTC_AVAILABLE_SUPPLY, EXTERNAL_BTC_HOLDING_FRACTION } from '../../constants/gameConstants';
import { TECH_MILESTONES } from '../../techTree/techTreeMilestonesData';
import { snapshotBaselineTechMilestoneCatalogForNewGame } from '../../techTree/techMilestoneCatalogSync';

describe('deserializeGameState', () => {
    it('returns input unchanged when companies is already a Map', () => {
        const state = minimalGameState();
        state.timeControl = new TimeControlImpl(1);
        state.companies.set('c1', minimalCompany({ id: 'c1' }));
        state.techMilestones = snapshotBaselineTechMilestoneCatalogForNewGame();
        const result = deserializeGameState(state);
        expect(result).toBe(state);
        expect(result.companies).toBe(state.companies);
    });

    it('normalizes float monetary tails on live Map-based GameState', () => {
        const state = minimalGameState({ macro: minimalMacro() });
        state.timeControl = new TimeControlImpl(1);
        state.companies.set(
            'c1',
            minimalCompany({
                id: 'c1',
                cash: 6576814933.842142,
                creditLine: 7407670153.163915,
                dailyRevenue: 43587360.47038043
            })
        );
        deserializeGameState(state);
        const c = state.companies.get('c1')!;
        expect(Number.isInteger(c.cash)).toBe(true);
        expect(Number.isInteger(c.creditLine)).toBe(true);
        expect(Number.isInteger(c.dailyRevenue)).toBe(true);
        expect(c.cash).toBe(6576814934);
    });

    it('preserves fractional BTC-denominated daily values under Bitcoin standard', () => {
        const state = minimalGameState({
            macro: minimalMacro({
                monetaryStandard: 'bitcoin',
                assetPrices: { stockIndex: 1, bondIndex: 1, gold: 1, bitcoin: 50_000, realEstate: 1 }
            })
        });
        state.timeControl = new TimeControlImpl(1);
        state.companies.set(
            'c1',
            minimalCompany({
                id: 'c1',
                cash: 3.49,
                dailyRevenue: 0.42,
                dailyCosts: {
                    payroll: 0.12,
                    aiServices: 0.04,
                    infrastructure: 0.03,
                    debtService: 0.01,
                    rdSpend: 0.09,
                    marketingSpend: 0.08,
                    taxes: 0.02,
                    total: 0.39
                },
                netWorth: 13.77
            })
        );

        deserializeGameState(state);
        const c = state.companies.get('c1')!;
        expect(c.cash).toBeCloseTo(3.49, 10);
        expect(c.dailyRevenue).toBeCloseTo(0.42, 10);
        expect(c.dailyCosts.total).toBeCloseTo(0.39, 10);
        expect(c.netWorth).toBeCloseTo(13.77, 10);
    });

    it('merges tech milestone globalProgress into module catalog when deserializing live GameState', () => {
        const quantum = TECH_MILESTONES.find(m => m.id === 'quantum_10_qubits');
        if (!quantum) throw new Error('quantum_10_qubits');
        const prevModule = quantum.globalProgress;
        quantum.globalProgress = 99;

        const state = minimalGameState({
            macro: minimalMacro(),
            techMilestones: snapshotBaselineTechMilestoneCatalogForNewGame(),
            timeControl: new TimeControlImpl(1)
        });
        state.companies.set('c1', minimalCompany({ id: 'c1' }));
        const tm = state.techMilestones.find(m => m.id === 'quantum_10_qubits');
        if (!tm) throw new Error('quantum in snapshot');
        tm.globalProgress = 12.5;

        deserializeGameState(state);

        expect(quantum.globalProgress).toBe(12.5);
        quantum.globalProgress = prevModule;
    });

    it('converts serialized object to Map-based GameState', () => {
        const state = minimalGameState();
        state.timeControl = new TimeControlImpl(1);
        state.companies.set('c1', minimalCompany({ id: 'c1' }));
        const serialized = serializeGameState(state);
        const restored = deserializeGameState(serialized);
        expect(restored.companies instanceof Map).toBe(true);
        expect(restored.proposals instanceof Map).toBe(true);
        expect(restored.currentDate instanceof Date).toBe(true);
        expect(restored.timeControl).toBeInstanceOf(TimeControlImpl);
    });

    it('clamps time votes to config maxTimeRate when deserializing', () => {
        const state = minimalGameState();
        state.config = { ...state.config, maxTimeRate: 30 };
        state.timeControl = new TimeControlImpl(1, 30);
        state.timeControl.setPlayerVote('p1', 25);
        state.companies.set('c1', minimalCompany({ id: 'c1', founderId: 'p1' }));
        const restored = deserializeGameState(serializeGameState(state));
        expect(restored.config?.maxTimeRate).toBe(30);
        expect(restored.timeControl.playerVotes.get('p1')).toBe(25);
    });

    it('clamps wire votes above maxTimeRate to the configured ceiling', () => {
        const serialized = {
            companies: {},
            proposals: {},
            currentDate: '2035-06-01',
            config: {
                startDate: '2030-01-01',
                maxTimeRate: 10,
                maxPlayers: 4,
                aiPlayerCount: 0,
                aiDifficulty: 'medium',
                endCondition: { type: 'any' },
                baseTimeRate: 1,
                startingTier: 'small',
                startingCapitalRange: [0, 0],
                startingEmployeeRange: [0, 0],
                initialAssetPrices: {
                    stockIndex: 100,
                    bondIndex: 100,
                    goldPerOz: 2000,
                    bitcoinPrice: 50000,
                    realEstateIndex: 100
                },
                blackSwanMultiplier: 1,
                inflationVolatilityMultiplier: 1,
                btcPassiveAdoptionDailyK: 0.00042,
                negativeOutcomeBias: 1,
                wealthWeight: 0.7,
                humanityWeight: 0.3
            },
            timeControl: { baseRate: 1, playerVotes: { p1: 25 } },
            eventLog: [],
            macro: {},
            macroHistory: []
        };
        const restored = deserializeGameState(serialized as Parameters<typeof deserializeGameState>[0]);
        expect(restored.timeControl.playerVotes.get('p1')).toBe(10);
    });

    it('fills timeControl.playerVotes from company.timeVote when the vote map omits the founder', () => {
        const state = minimalGameState();
        state.timeControl = new TimeControlImpl(1);
        state.companies.set('c1', minimalCompany({ id: 'c1', founderId: 'solo', timeVote: 5 }));
        const serialized = serializeGameState(state) as unknown as Record<string, unknown>;
        const tc = serialized.timeControl as { playerVotes?: Record<string, number> };
        tc.playerVotes = {};
        const restored = deserializeGameState(serialized as unknown as Parameters<typeof deserializeGameState>[0]);
        expect(restored.timeControl.playerVotes.get('solo')).toBe(5);
    });

    it('copies timeControl.actualRate from wire into serverActualTimeRate', () => {
        const state = minimalGameState();
        state.timeControl = new TimeControlImpl(1);
        state.companies.set('c1', minimalCompany({ id: 'c1' }));
        state.timeControl.setPlayerVote('p1', 10);
        state.timeControl.setPlayerVote('p2', 1);
        const serialized = serializeGameState(state, new Set(['p1', 'p2']));
        expect(serialized.timeControl.actualRate).toBe(5.5);
        const restored = deserializeGameState(serialized);
        expect(restored.serverActualTimeRate).toBe(5.5);
    });

    it('preserves events when present in serialized data', () => {
        const serialized = {
            companies: {},
            proposals: {},
            currentDate: '2035-06-01',
            timeControl: { baseRate: 1, playerVotes: {} },
            eventLog: [],
            events: [{ id: 'e1', name: 'Test Event' }],
            macro: {},
            macroHistory: []
        };
        const restored = deserializeGameState(serialized as any);
        expect(restored.events).toHaveLength(1);
        expect(restored.events[0]).toEqual({ id: 'e1', name: 'Test Event' });
    });

    it('uses empty events array when events absent', () => {
        const serialized = {
            companies: {},
            proposals: {},
            currentDate: '2035-06-01',
            timeControl: { baseRate: 1, playerVotes: {} },
            eventLog: [],
            macro: {},
            macroHistory: []
        };
        const restored = deserializeGameState(serialized as any);
        expect(restored.events).toEqual([]);
    });

    it('throws when under Bitcoin standard and total portfolio.bitcoin exceeds allocable supply', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const displaySupply = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const companyState = minimalCompany({ id: 'c1' });
        companyState.portfolio.bitcoin = displaySupply + 1;
        const serialized = {
            companies: { c1: companyState },
            proposals: {},
            currentDate: '2035-06-01',
            timeControl: { baseRate: 1, playerVotes: {} },
            eventLog: [],
            macro: {
                monetaryStandard: 'bitcoin',
                btcCirculatingSupply: supply,
                globalGdp: 1e15
            },
            macroHistory: []
        };
        expect(() => deserializeGameState(serialized as any)).toThrow(
            /total portfolio\.bitcoin.*exceeds allocable supply/
        );
    });

    it('does not throw when under Bitcoin standard and total portfolio.bitcoin equals allocable supply', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const displaySupply = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const companyState = minimalCompany({ id: 'c1' });
        companyState.portfolio.bitcoin = displaySupply;
        const serialized = {
            companies: { c1: companyState },
            proposals: {},
            currentDate: '2035-06-01',
            timeControl: { baseRate: 1, playerVotes: {} },
            eventLog: [],
            macro: {
                monetaryStandard: 'bitcoin',
                btcCirculatingSupply: supply,
                globalGdp: 1e15
            },
            macroHistory: []
        };
        expect(() => deserializeGameState(serialized as any)).not.toThrow();
    });

    it('does not throw when not under Bitcoin standard even if portfolio.bitcoin is large', () => {
        const companyState = minimalCompany({ id: 'c1' });
        companyState.portfolio.bitcoin = 1e15;
        const serialized = {
            companies: { c1: companyState },
            proposals: {},
            currentDate: '2035-06-01',
            timeControl: { baseRate: 1, playerVotes: {} },
            eventLog: [],
            macro: { monetaryStandard: 'fiat', globalGdp: 1e15 },
            macroHistory: []
        };
        expect(() => deserializeGameState(serialized as any)).not.toThrow();
    });

    it('throws when timeControl is missing', () => {
        const companyState = minimalCompany({ id: 'c1' });
        const serialized = {
            companies: { c1: companyState },
            proposals: {},
            currentDate: '2035-06-01',
            eventLog: [],
            macro: { globalGdp: 1e15, assetPrices: { bitcoin: 1 } },
            macroHistory: []
        };
        expect(() => deserializeGameState(serialized as any)).toThrow(/timeControl is required/);
    });

    it('allows timeControl.baseRate to be zero', () => {
        const companyState = minimalCompany({ id: 'c1' });
        const serialized = {
            companies: { c1: companyState },
            proposals: {},
            currentDate: '2035-06-01',
            timeControl: { baseRate: 0, playerVotes: {} },
            eventLog: [],
            macro: { globalGdp: 1e15, assetPrices: { bitcoin: 1 } },
            macroHistory: []
        };
        expect(() => deserializeGameState(serialized as any)).not.toThrow();
    });

    it('throws when timeControl.baseRate is negative', () => {
        const companyState = minimalCompany({ id: 'c1' });
        const serialized = {
            companies: { c1: companyState },
            proposals: {},
            currentDate: '2035-06-01',
            timeControl: { baseRate: -1, playerVotes: {} },
            eventLog: [],
            macro: { globalGdp: 1e15, assetPrices: { bitcoin: 1 } },
            macroHistory: []
        };
        expect(() => deserializeGameState(serialized as any)).toThrow(
            /timeControl\.baseRate must be a non-negative number/
        );
    });

    it('throws when a company has invalid sharesOutstanding', () => {
        const companyState = minimalCompany({ id: 'c1', sharesOutstanding: 0 });
        const serialized = {
            companies: { c1: companyState },
            proposals: {},
            currentDate: '2035-06-01',
            timeControl: { baseRate: 1, playerVotes: {} },
            eventLog: [],
            macro: {
                globalGdp: 1e15,
                assetPrices: { bitcoin: 50_000, stockIndex: 100, gold: 1, bondIndex: 1, realEstate: 1 }
            },
            macroHistory: []
        };
        expect(() => deserializeGameState(serialized as any)).toThrow(/Invalid sharesOutstanding/);
    });

    it('throws when currentDate is missing', () => {
        const companyState = minimalCompany({ id: 'c1' });
        const serialized = {
            companies: { c1: companyState },
            proposals: {},
            timeControl: { baseRate: 1, playerVotes: {} },
            eventLog: [],
            macro: {
                globalGdp: 1e15,
                assetPrices: { bitcoin: 50_000, stockIndex: 100, gold: 1, bondIndex: 1, realEstate: 1 }
            },
            macroHistory: []
        };
        expect(() => deserializeGameState(serialized as any)).toThrow(/Date is required/);
    });

    it('keeps server pending policy rows even when local fiatConfidence fails the macro gate', () => {
        const state = minimalGameState({
            macro: minimalMacro({
                fiatConfidence: 90,
                pendingPolicyQuestions: [
                    {
                        question: {
                            id: 'btc_public_obligations_btc',
                            milestoneId: 'advanced_llms',
                            questionText: 'Should governments accept Bitcoin for tax settlement?',
                            baseProbability: 0.38,
                            requirements: [],
                            effectsYes: [],
                            effectsNo: []
                        },
                        votes: new Map(),
                        deadline: new Date(Date.now() + 60_000),
                        voteDeadlineAt: Date.now() + 60_000,
                        resolved: false
                    }
                ]
            })
        });
        state.timeControl = new TimeControlImpl(1);
        state.companies.set('c1', minimalCompany({ id: 'c1' }));

        const restored = deserializeGameState(state);
        expect(restored.macro.pendingPolicyQuestions).toHaveLength(1);
        expect(restored.macro.pendingPolicyQuestions[0]?.question.id).toBe('btc_public_obligations_btc');
    });
});
