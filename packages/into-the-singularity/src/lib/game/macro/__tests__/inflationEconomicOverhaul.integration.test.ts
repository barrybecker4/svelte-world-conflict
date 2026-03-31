import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { checkMonetaryStandardTransition } from '../indicators/monetaryTransition';
import { updateDebtToGdp } from '../indicators/debtToGdp';
import { processBlackSwanEvents } from '../../events/EventProcessor';
import { createInitialGameState } from '../../state/gameStateFactory';
import type { GameConfiguration, PlayerSetup } from '../../types';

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

describe('Inflation Economic Overhaul integration tests', () => {
    describe('Transitional phase when inflation >= 20%', () => {
        it('enters transitional when inflationRate >= 0.20 even with high fiat confidence', () => {
            const config = minimalConfig();
            const setup = minimalPlayerSetup();
            const state = createInitialGameState(config, setup, 'player-1');
            state.macro.inflationRate = 0.21;
            state.macro.bitcoinAdoption = 20;
            state.macro.fiatConfidence = 70;
            state.macro.monetaryStandard = 'fiat';

            checkMonetaryStandardTransition(state.macro, state);

            expect(state.macro.monetaryStandard).toBe('transitional');
        });
    });

    describe('Debt-to-GDP in macro display', () => {
        it('debtToGdp is included in MacroState and initial state', () => {
            const config = minimalConfig();
            const setup = minimalPlayerSetup();
            const state = createInitialGameState(config, setup, 'player-1');
            expect(state.macro.debtToGdp).toBeDefined();
            expect(typeof state.macro.debtToGdp).toBe('number');
            expect(state.macro.debtToGdp).toBeGreaterThanOrEqual(0);
        });
    });

    describe('Debt-to-GDP update', () => {
        it('debtToGdp fluctuates over multiple quarters', () => {
            const config = minimalConfig();
            const setup = minimalPlayerSetup();
            const state = createInitialGameState(config, setup, 'player-1');
            state.macro.debtToGdp = 1.0;
            state.macro.monetaryStandard = 'fiat';

            const initial = state.macro.debtToGdp;
            for (let i = 0; i < 20; i++) {
                updateDebtToGdp(state.macro);
            }

            expect(state.macro.debtToGdp).not.toBe(initial);
        });

        it('debtToGdp decreases toward zero under Bitcoin standard (quarterly paydown)', () => {
            const config = minimalConfig();
            const setup = minimalPlayerSetup();
            const state = createInitialGameState(config, setup, 'player-1');
            state.macro.debtToGdp = 1.2;
            state.macro.monetaryStandard = 'bitcoin';

            const initial = state.macro.debtToGdp;
            for (let i = 0; i < 10; i++) {
                updateDebtToGdp(state.macro);
            }

            expect(state.macro.debtToGdp).toBeLessThan(initial);
            expect(state.macro.debtToGdp).toBeGreaterThanOrEqual(0);
        });
    });

    describe('Hyperinflation cascade prerequisites', () => {
        let restoreRandom: () => void;

        beforeEach(() => {
            const originalRandom = Math.random;
            vi.stubGlobal('Math.random', () => 0.01);
            restoreRandom = () => {
                vi.stubGlobal('Math.random', originalRandom);
            };
        });

        afterEach(() => {
            restoreRandom();
        });

        it('hyperinflation event has correct prerequisites (inflation_20, debt_to_gdp_1)', () => {
            const config = minimalConfig();
            const setup = minimalPlayerSetup();
            const state = createInitialGameState(config, setup, 'player-1');
            state.config.startDate = new Date('2028-01-01');
            state.currentDate = new Date('2030-06-15');
            state.macro.inflationRate = 0.25;
            state.macro.debtToGdp = 1.2;
            state.macro.occurredEventIds = ['inflation_spike'];
            state.macro.pendingCascades = [{ eventId: 'hyperinflation', triggerDate: new Date('2030-05-01') }];

            processBlackSwanEvents(state);

            expect(state.macro.occurredEventIds).toContain('hyperinflation');
        });
    });

    describe('Societal collapse from nuclear war', () => {
        let restoreRandom: () => void;

        beforeEach(() => {
            const originalRandom = Math.random;
            vi.stubGlobal('Math.random', () => 0.01);
            restoreRandom = () => {
                vi.stubGlobal('Math.random', originalRandom);
            };
        });

        afterEach(() => {
            restoreRandom();
        });

        it('nuclear_war_limited cascades to societal_collapse when conditions met', () => {
            const config = minimalConfig();
            const setup = minimalPlayerSetup();
            const state = createInitialGameState(config, setup, 'player-1');
            state.config.startDate = new Date('2028-01-01');
            state.currentDate = new Date('2031-06-15');
            state.macro.occurredEventIds = ['major_war', 'nuclear_war_limited'];
            state.macro.pendingCascades = [{ eventId: 'societal_collapse', triggerDate: new Date('2031-03-01') }];

            processBlackSwanEvents(state);

            expect(state.macro.occurredEventIds).toContain('societal_collapse');
        });
    });
});
