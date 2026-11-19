import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import { addDays } from '#lib/game/utils/dateUtils.js';
import { advanceGlobalTech, TECH_MILESTONES } from '#lib/game/techTree/techTree.js';
import type { TechMilestone } from '#lib/game/techTree/techTreeMilestonesTypes.js';
import { createInitialGameState } from '#lib/game/state/gameStateFactory.js';
import { processBlackSwanEvents } from '#lib/game/events/EventProcessor.js';
import { BLACK_SWAN_EVENTS } from '#lib/game/events/eventCatalog.js';
import { createMacroSnapshotFromMacro } from '#lib/game/utils/macroSnapshotUtils.js';
import { executeGameSimulationDay } from '#lib/game/simulation/simulationDay.js';
import { hydrateGameState } from '#lib/game/simulation/hydrateGameState.js';
import type { GameConfiguration, PlayerSetup } from '#lib/game/types.js';

function minimalConfig(overrides: Partial<GameConfiguration> = {}): GameConfiguration {
    return {
        maxPlayers: 4,
        aiPlayerCount: 0,
        aiDifficulty: 'medium',
        startDate: new Date('2030-01-01'),
        endCondition: { type: 'lastPlayerStanding' },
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
        wealthWeight: 0.7,
        humanityWeight: 0.3,
        ...overrides
    } as GameConfiguration;
}

function minimalPlayerSetup(overrides: Partial<PlayerSetup> = {}): PlayerSetup {
    return {
        companyName: 'Test Corp',
        industry: 'ai_ml',
        location: 'san_francisco',
        startingTier: 'medium',
        ...overrides
    };
}

/** Slim catalog: full `TECH_MILESTONES` singularity has many prerequisites; this isolates scheduling behavior. */
function singularitySchedulingCatalog(): TechMilestone[] {
    return [
        {
            id: 'advanced_llms',
            name: 'Advanced LLMs',
            category: 'ai',
            description: '',
            prerequisites: [],
            difficulty: 1,
            displayOrder: 0,
            licenseTier: 2,
            globalProgress: 100,
            effects: []
        },
        {
            id: 'asi',
            name: 'ASI',
            category: 'ai',
            description: '',
            prerequisites: ['advanced_llms'],
            difficulty: 1,
            displayOrder: 0,
            licenseTier: 3,
            globalProgress: 100,
            effects: []
        },
        {
            id: 'singularity',
            name: 'The Singularity',
            category: 'ai',
            description: 'Test milestone for singularity scheduling',
            prerequisites: ['asi'],
            minDaysAfterPrereq: 0,
            difficulty: 1,
            displayOrder: 6,
            licenseTier: 3,
            globalProgress: 100,
            effects: [{ type: 'macro_change', macroField: 'singularityReached', macroValue: 1 }]
        }
    ];
}

describe('singularity deferred event', () => {
    describe('advanceGlobalTech', () => {
        let restoreRandom: () => void;

        beforeEach(() => {
            const originalRandom = Math.random;
            vi.stubGlobal('Math.random', () => 0.99);
            restoreRandom = () => {
                vi.stubGlobal('Math.random', originalRandom);
            };
        });

        afterEach(() => {
            restoreRandom();
        });

        it('sets singularityEventScheduledFor 7 days ahead and does not set singularityReached when singularity unlocks', () => {
            const config = minimalConfig();
            const setup = minimalPlayerSetup();
            const state = createInitialGameState(config, setup, 'player-1');
            // advanced_llms is at globalProgress 100 in catalog data; include it here so it does not consume
            // a global unlock slot before singularity (daily cap still applies to other ready milestones).
            state.macro.achievedMilestones = ['asi', 'advanced_llms'];
            // ASI at least 180 days before so minDaysAfterPrereq is satisfied
            const gameDate = new Date(2050, 0, 1);
            state.macro.achievedMilestoneDates = {
                asi: addDays(gameDate, -200).toISOString(),
                advanced_llms: addDays(gameDate, -400).toISOString()
            };
            state.macro.singularityReached = false;
            const catalog = singularitySchedulingCatalog();

            advanceGlobalTech(state.macro, gameDate, catalog);

            expect(state.macro.achievedMilestones).toContain('singularity');
            expect(state.macro.singularityReached).toBe(false);
            expect(state.macro.singularityEventScheduledFor).toBeDefined();
            expect(state.macro.singularityEventScheduledFor!.getTime()).toBe(addDays(gameDate, 7).getTime());
        });

        it('does not unlock milestone until minDaysAfterPrereq has passed since latest prerequisite', () => {
            const state = createInitialGameState(minimalConfig(), minimalPlayerSetup(), 'player-1');
            const baseDate = new Date(2029, 0, 1);
            state.macro.achievedMilestones = ['quantum_10_qubits', 'advanced_llms', 'multimodal_agents'];
            state.macro.achievedMilestoneDates = {
                quantum_10_qubits: baseDate.toISOString(),
                advanced_llms: baseDate.toISOString(),
                multimodal_agents: baseDate.toISOString()
            };
            const catalog = structuredClone(TECH_MILESTONES);
            const q100 = catalog.find(m => m.id === 'quantum_100_qubits');
            if (!q100) throw new Error('quantum_100_qubits milestone not found');
            q100.globalProgress = 100;

            advanceGlobalTech(state.macro, baseDate, catalog);
            expect(state.macro.achievedMilestones).not.toContain('quantum_100_qubits');

            const laterDate = addDays(baseDate, 200);
            advanceGlobalTech(state.macro, laterDate, catalog);
            expect(state.macro.achievedMilestones).toContain('quantum_100_qubits');
            expect(state.macro.achievedMilestoneDates?.['quantum_100_qubits']).toBe(laterDate.toISOString());
        });
    });

    describe('GameLoop processDayTick', () => {
        it('when schedule date reached, fires singularity_near, appends eventLog, queues cascade, clears schedule; singularityReached still false', () => {
            const config = minimalConfig();
            const setup = minimalPlayerSetup();
            const state = createInitialGameState(config, setup, 'player-1');
            state.macro.achievedMilestones = ['asi', 'singularity'];
            state.macro.singularityEventScheduledFor = new Date(state.currentDate.getTime());
            state.macro.singularityReached = false;
            state.macro.pendingCascades = [];
            state.macroHistory = [
                { date: new Date(state.currentDate), indicators: createMacroSnapshotFromMacro(state.macro) }
            ];

            hydrateGameState(state);
            const broadcastState = {
                previousSharePriceByCompany: new Map(),
                lastSharePriceWarningDayByCompany: new Map()
            };
            executeGameSimulationDay({
                state,
                broadcastState,
                simulationRng: new RandomNumberGenerator('singularity-near-day')
            });

            expect(state.macro.singularityReached).toBe(false);
            expect(state.macro.singularityEventScheduledFor).toBeUndefined();
            expect(state.macro.activeEvents.some(e => e.id === 'singularity_near')).toBe(true);
            expect(
                state.eventLog.some(
                    e =>
                        (e.type === 'black_swan' || e.type === 'world_event') &&
                        (e.data as { eventId?: string })?.eventId === 'singularity_near'
                )
            ).toBe(true);
            const singularityCascade = state.macro.pendingCascades.find(c => c.eventId === 'singularity');
            expect(singularityCascade).toBeDefined();
            const sixWeeksMs = 6 * 7 * 24 * 60 * 60 * 1000;
            expect(singularityCascade!.triggerDate.getTime()).toBeGreaterThanOrEqual(state.currentDate.getTime());
            expect(singularityCascade!.triggerDate.getTime()).toBeLessThanOrEqual(
                state.currentDate.getTime() + sixWeeksMs + 24 * 60 * 60 * 1000
            );
        });

        it('when cascade trigger date reached, fires singularity event and sets singularityReached', () => {
            expect(BLACK_SWAN_EVENTS.some(e => e.id === 'singularity')).toBe(true);

            const config = minimalConfig({ startDate: new Date('2000-01-01') });
            const setup = minimalPlayerSetup();
            const state = createInitialGameState(config, setup, 'player-1');
            state.macro.achievedMilestones = ['asi', 'singularity'];
            state.macro.singularityEventScheduledFor = undefined;
            state.macro.singularityReached = false;
            state.currentDate = new Date('2030-02-01');
            state.macro.pendingCascades = [{ eventId: 'singularity', triggerDate: new Date('2030-01-31') }];
            const initialPendingCount = state.macro.pendingCascades.length;

            processBlackSwanEvents(state, new RandomNumberGenerator('singularity-cascade-bs'));

            expect(initialPendingCount).toBe(1);
            expect(state.macro.pendingCascades.length).toBe(0);
            expect(state.macro.activeEvents.some(e => e.id === 'singularity')).toBe(true);
            expect(state.macro.singularityReached).toBe(true);
            expect(
                state.eventLog.some(
                    e =>
                        (e.type === 'black_swan' || e.type === 'world_event') &&
                        (e.data as { eventId?: string })?.eventId === 'singularity'
                )
            ).toBe(true);
        });

        it('cascade-triggered bitcoin_quantum_crack updates macro history so price chart shows 99% crash', () => {
            const config = minimalConfig({
                startDate: new Date('2030-01-01'),
                blackSwanMultiplier: 0
            });
            const setup = minimalPlayerSetup();
            const state = createInitialGameState(config, setup, 'player-1');
            const btcBefore = 100_000;
            state.macro.assetPrices.bitcoin = btcBefore;
            state.macro.achievedMilestones = ['quantum_100k_qubits'];
            state.currentDate = new Date('2030-02-15');
            state.tickCount = 50;
            state.macro.pendingCascades = [{ eventId: 'bitcoin_quantum_crack', triggerDate: new Date('2030-02-14') }];
            const snapshotIndicators = {
                gdpGrowthRate: 0,
                globalGdp: 1e14,
                inflationRate: 0,
                unemploymentRate: 0,
                interestRate: 0,
                debtToGdp: 1,
                marketSentiment: 0.5,
                bitcoinAdoption: 20,
                fiatConfidence: 50,
                btcDeflationRate: 0,
                aiWorkforcePercentage: 0,
                assetPrices: {
                    stockIndex: 100,
                    bondIndex: 100,
                    gold: 2000,
                    bitcoin: btcBefore,
                    realEstate: 300_000
                },
                companySharePrices: {} as Record<string, number>
            };
            state.macroHistory = [
                { date: new Date('2030-02-14'), indicators: snapshotIndicators },
                { date: new Date('2030-02-15'), indicators: snapshotIndicators }
            ];

            hydrateGameState(state);
            const broadcastState = {
                previousSharePriceByCompany: new Map(),
                lastSharePriceWarningDayByCompany: new Map()
            };
            executeGameSimulationDay({
                state,
                broadcastState,
                simulationRng: new RandomNumberGenerator('bitcoin-quantum-day')
            });

            expect(state.macro.activeEvents.some(e => e.id === 'bitcoin_quantum_crack')).toBe(true);
            const lastSnapshot = state.macroHistory[state.macroHistory.length - 1];
            const btcInHistory = lastSnapshot.indicators.assetPrices?.bitcoin ?? 0;
            expect(btcInHistory).toBeLessThan(btcBefore * 0.02);
            expect(btcInHistory).toBeGreaterThanOrEqual(0.01);
        });
    });
});
